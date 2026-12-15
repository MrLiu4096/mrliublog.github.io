-- Fixed cumulative baselines at cutover. Never increment the live visits column.
-- WP 8: 1915 + Firebase 33 => views_posts-aliyun-student-discount-index.md
-- WP 73: 3389 + Firebase 33 => views_posts-euclid-probe-auto-leveling-index.md
-- WP 111: 3836 + Firebase 60 => views_posts-quansheng-uv-k5-firmware-flash-index.md
-- WP 159: 3394 + Firebase 29 => views_posts-sdr-adsb-feeyo-index.md
-- WP 196: 4113 + Firebase 148 => views_posts-chromebook-audio-driver-on-windows-index.md
-- WP 26: 602 + Firebase 0 => wp_page_26
-- WP 28: 1388 + Firebase 0 => views_section_posts
-- WP 29: 360 + Firebase 15 => views_taxonomy_categories
INSERT INTO counts(id,previous) VALUES
  ('views_posts-aliyun-student-discount-index.md', 1948),
  ('views_posts-euclid-probe-auto-leveling-index.md', 3422),
  ('views_posts-quansheng-uv-k5-firmware-flash-index.md', 3896),
  ('views_posts-sdr-adsb-feeyo-index.md', 3423),
  ('views_posts-chromebook-audio-driver-on-windows-index.md', 4261),
  ('wp_page_26', 602),
  ('views_section_posts', 1388),
  ('views_taxonomy_categories', 375)
ON CONFLICT(id) DO UPDATE SET previous=excluded.previous
WHERE counts.previous < excluded.previous;
