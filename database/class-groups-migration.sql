USE datn_learning;

CREATE TABLE IF NOT EXISTS class_groups (
  group_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  class_id BIGINT UNSIGNED NOT NULL,
  title VARCHAR(180) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_study_group_class FOREIGN KEY (class_id) REFERENCES course_classes(class_id) ON DELETE CASCADE,
  UNIQUE KEY uq_study_group_title (class_id, title),
  UNIQUE KEY uq_study_group_class (group_id, class_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS class_group_members (
  group_id BIGINT UNSIGNED NOT NULL,
  class_id BIGINT UNSIGNED NOT NULL,
  student_id BIGINT UNSIGNED NOT NULL,
  joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (group_id, student_id),
  CONSTRAINT fk_study_group_member_group FOREIGN KEY (group_id, class_id) REFERENCES class_groups(group_id, class_id) ON DELETE CASCADE,
  CONSTRAINT fk_study_group_member_class FOREIGN KEY (class_id, student_id) REFERENCES course_class_members(class_id, student_id) ON DELETE CASCADE,
  INDEX idx_study_group_student (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
