-- Liên kết video và video đề xuất trong bản sửa bài học.
USE datn_learning;
CREATE TABLE IF NOT EXISTS lesson_videos (
 lesson_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 youtube_video_id CHAR(11) NOT NULL,
 CONSTRAINT fk_lesson_video_lesson FOREIGN KEY(lesson_id) REFERENCES lessons(lesson_id) ON DELETE CASCADE
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS lesson_revision_videos (
 revision_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
 base_video_id CHAR(11) NULL,
 proposed_video_id CHAR(11) NULL,
 CONSTRAINT fk_lesson_revision_video FOREIGN KEY(revision_id) REFERENCES lesson_revisions(revision_id) ON DELETE CASCADE
) ENGINE=InnoDB;
