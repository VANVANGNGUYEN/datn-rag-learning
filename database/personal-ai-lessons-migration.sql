-- Bài học AI riêng theo học viên.
USE datn_learning;
CREATE TABLE IF NOT EXISTS personal_ai_lessons (
 personal_lesson_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 student_id BIGINT UNSIGNED NOT NULL,
 course_id BIGINT UNSIGNED NOT NULL,
 topic_id BIGINT UNSIGNED NOT NULL,
 title VARCHAR(180) NOT NULL,
 goal VARCHAR(300) NULL,
 level ENUM('basic','intermediate','advanced') NOT NULL,
 mastery_score DECIMAL(5,2) NULL,
 content LONGTEXT NOT NULL,
 sources_json JSON NOT NULL,
 is_completed BOOLEAN NOT NULL DEFAULT FALSE,
 feedback ENUM('helpful','unhelpful') NULL,
 created_at DATETIME NOT NULL,
 updated_at DATETIME NOT NULL,
 CONSTRAINT fk_personal_lesson_student FOREIGN KEY(student_id) REFERENCES users(user_id) ON DELETE CASCADE,
 CONSTRAINT fk_personal_lesson_course FOREIGN KEY(course_id) REFERENCES courses(course_id) ON DELETE CASCADE,
 CONSTRAINT fk_personal_lesson_topic FOREIGN KEY(topic_id) REFERENCES topics(topic_id) ON DELETE CASCADE,
 INDEX idx_personal_lesson_student(student_id,created_at)
) ENGINE=InnoDB;
