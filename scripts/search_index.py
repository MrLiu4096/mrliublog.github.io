"""Notify IndexNow only after publication. State contains public URLs and hashes."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import time
from urllib.parse import unquote, urlsplit
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

HOST = "www.ljx1.com"
BASE = "https://" + HOST
REPO = "MrLiu4096/mrliublog.github.io"
ROOT = Path(__file__).resolve().parents[1]
STATE = Path.home() / ".local" / "state" / "ljx1-blog" / "search.json"
SITEMAP = BASE + "/sitemap.xml"


def http(url, payload=None):
    # Retry only idempotent reads. A timed-out POST may already have arrived.
    if payload is not None:
        return request(url, payload)
    for attempt in range(3):
        try:
            status, body = request(url)
            if status not in (408, 500, 502, 503, 504) or attempt == 2:
                return status, body
        except RuntimeError:
            if attempt == 2:
                raise
        time.sleep(2 ** attempt)


def request(url, payload=None):
    # Supply the public IndexNow ownership proof through stdin, never log it.
    config = "url = " + json.dumps(url) + "\n"
    if payload:
        config += 'header = "Content-Type: application/json; charset=utf-8"\n'
        config += "data-binary = " + json.dumps(json.dumps(payload)) + "\n"
    r = subprocess.run(["curl", "-q", "-s", "--proto", "=https", "--max-time", "25",
                        "-w", "%{http_code}", "--config", "-"],
                       input=config.encode(), capture_output=True)
    if r.returncode:
        raise RuntimeError(f"HTTPS failed (curl {r.returncode})")
    return int(r.stdout[-3:]), r.stdout[:-3]


def get(url):
    code, body = http(url)
    if code != 200 or not body:
        raise RuntimeError(f"Expected a published resource, got HTTP {code}")
    return body


def github(path):
    if os.getenv("GITHUB_ACTIONS") and os.getenv("GH_TOKEN"):
        return json.loads(subprocess.check_output(["gh", "api", f"repos/{REPO}/{path}"]))
    return json.loads(get(f"https://api.github.com/repos/{REPO}/{path}"))


def deployed():
    target = os.getenv("GITHUB_SHA")
    for _ in range(60):
        runs = github("commits/" + (target or "main") + "/check-runs")["check_runs"]
        checks = [r for r in runs if r["app"]["id"] == 85455
                  and r["name"] == "Cloudflare Pages"
                  and (not target or r["head_sha"] == target)]
        checks.sort(key=lambda item: item["id"], reverse=True)
        if checks and checks[0]["status"] == "completed":
            if checks[0]["conclusion"] != "success":
                raise RuntimeError("Production deployment failed")
            return checks[0]["head_sha"]
        if not target:
            return None
        time.sleep(20)
    raise RuntimeError("Timed out waiting for Cloudflare Pages")


def sitemap():
    robots = RobotFileParser()
    robots.parse(get(BASE + "/robots.txt").decode().splitlines())
    if SITEMAP not in (robots.site_maps() or []):
        raise RuntimeError("Sitemap missing from robots.txt")
    root = ElementTree.fromstring(get(SITEMAP))
    urls = [loc.text for loc in root.findall("./{*}url/{*}loc")]
    if not urls or len(urls) != len(set(urls)):
        raise RuntimeError("Empty sitemap or duplicate URLs")
    for url in urls:
        u = urlsplit(url)
        if (u.scheme != "https" or u.netloc != HOST or u.query or u.fragment
                or not all(robots.can_fetch(bot, url) for bot in ["Googlebot", "Bingbot"])):
            raise RuntimeError("Non-canonical or blocked URL in sitemap")
    return sorted(urls)


def fingerprint(url):
    html = get(url).decode()
    if "</html>" not in html.lower() or re.search(r'<meta[^>]*\bnoindex\b', html, re.I):
        raise RuntimeError("Unexpected or non-indexable page: " + url)
    # Ignore edge-injected analytics and rotating email obfuscation.
    html = re.sub(r'<script[^>]+(?:cloudflareinsights|/cdn-cgi/)[^>]*>.*?</script>', '', html, flags=re.S)
    html = re.sub(r'(data-cfemail=|email-protection#)"?[0-9a-fA-F]{10,}', '', html)
    return hashlib.sha256(html.encode()).hexdigest()


def changed(old, current):
    return sorted(url for url, digest in current.items() if old.get(url) != digest)


def from_push(urls):
    # Recover published changes after cache expiry without submitting draft paths.
    base, head = os.getenv("PUSH_BASE", ""), os.getenv("GITHUB_SHA", "")
    if not all(re.fullmatch("[0-9a-f]{40}", x) and x != "0"*40 for x in (base, head)):
        return []
    files = github(f"compare/{base}...{head}")["files"]
    changed_paths = {item["filename"] for item in files}
    result = []
    for url in urls:
        slug = unquote(urlsplit(url).path.strip("/"))
        folder = slug + "/" if slug else ""
        sources = {"content/" + folder + name for name in ("index.md", "_index.md")}
        sources.add("content/" + slug + ".md")
        sources.add("static/" + folder + "index.html")
        if sources & changed_paths:
            result.append(url)
    return sorted(result)


def notify(urls):
    keys = [p.stem for p in (ROOT / "static").glob("*.txt")
            if re.fullmatch(r"[a-f0-9]{32}", p.stem) and p.read_text().strip() == p.stem]
    if len(keys) != 1:
        raise RuntimeError("Expected one IndexNow ownership file")
    location = BASE + "/" + keys[0] + ".txt"
    if get(location).strip() != keys[0].encode():
        raise RuntimeError("IndexNow ownership file mismatch")
    code, _ = http("https://api.indexnow.org/indexnow",
                   dict(host=HOST, key=keys[0], keyLocation=location, urlList=urls))
    print("IndexNow HTTP", code, "URLs", len(urls))
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            print(f"IndexNow 返回 HTTP {code}。", file=summary)
    if code not in (200, 202):
        raise RuntimeError("IndexNow did not accept the notification")


def run(submit):
    previous = json.loads(STATE.read_text()) if STATE.exists() else {}
    sha = deployed()
    if not sha or sha == previous.get("sha"):
        print("No new successful production deployment.")
        return
    print("Verified Cloudflare Pages deployment", sha[:10], flush=True)
    urls = sitemap()
    print("Sitemap and crawler checks passed:", len(urls))
    current = {url: fingerprint(url) for url in urls}
    # On initial setup (or cache eviction), do not re-submit the entire site.
    old = previous.get("pages", current)
    updates = changed(old, current) if previous else from_push(urls)
    for url in sorted(set(old) - set(current)):
        if urlsplit(url).netloc != HOST or urlsplit(url).scheme != "https":
            raise RuntimeError("Unexpected host in previous snapshot")
        status, _ = http(url)
        if status not in (200, 301, 302, 307, 308, 404, 410):
            raise RuntimeError("Cannot confirm removed page")
        if status in (404, 410):
            updates.append(url)
    if github("commits/main")["sha"] != sha:
        print("Main advanced while checking production. Deferring.")
        return
    print("Changed pages:", updates)
    if os.getenv("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as summary:
            print(f"Cloudflare Pages 已发布 `{sha[:10]}`。网站地图共 {len(urls)} 页，检测到 {len(updates)} 个网址变动。", file=summary)
    if not submit:
        return
    if updates:
        notify(updates)
    STATE.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    temp = STATE.with_suffix(".tmp")
    temp.write_text(json.dumps(dict(sha=sha, pages=current), sort_keys=True))
    temp.replace(STATE)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--submit", action="store_true", help="Send updates and save snapshot")
    parser.add_argument("--push", action="store_true",
                        help="Push main to origin. GitHub Actions handles indexing.")
    args = parser.parse_args()
    if args.push:
        git = ["git", "-C", str(ROOT)]
        def read(*options):
            return subprocess.check_output(git + list(options), text=True).strip()
        origin = read("remote", "get-url", "--push", "origin")
        if not re.fullmatch(r"(?:https://github[.]com/|git@github[.]com:)MrLiu4096/mrliublog[.]github[.]io(?:[.]git)?", origin, re.I):
            raise RuntimeError("Unexpected repository")
        if read("branch", "--show-current") != "main":
            raise RuntimeError("Switch to main before publishing")
        subprocess.run(git + ["push", "origin", "HEAD:refs/heads/main"], check=True)
    else:
        run(args.submit)
