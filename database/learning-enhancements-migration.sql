USE datn_learning;

CREATE TABLE IF NOT EXISTS assignment_audiences (
  assignment_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
  scope ENUM('course','class','group') NOT NULL DEFAULT 'course',
  class_id BIGINT UNSIGNED NULL,
  group_id BIGINT UNSIGNED NULL,
  CONSTRAINT fk_audience_assignment FOREIGN KEY (assignment_id) REFERENCES assignments(assignment_id) ON DELETE CASCADE,
  CONSTRAINT fk_audience_class FOREIGN KEY (class_id) REFERENCES course_classes(class_id) ON DELETE RESTRICT,
  CONSTRAINT fk_audience_group FOREIGN KEY (group_id, class_id) REFERENCES class_groups(group_id, class_id) ON DELETE RESTRICT,
  CONSTRAINT chk_assignment_audience CHECK (
    (scope='course' AND class_id IS NULL AND group_id IS NULL) OR
    (scope='class' AND class_id IS NOT NULL AND group_id IS NULL) OR
    (scope='group' AND class_id IS NOT NULL AND group_id IS NOT NULL)
  ),
  INDEX idx_audience_class (class_id),
  INDEX idx_audience_group (group_id, class_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS document_versions (
  version_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  document_id BIGINT UNSIGNED NOT NULL,
  version_number INT UNSIGNED NOT NULL,
  source_path VARCHAR(500) NOT NULL,
  file_name VARCHAR(255) NOT NULL,
  file_type ENUM('text','pdf') NOT NULL,
  checksum_sha256 CHAR(64) NOT NULL,
  created_by BIGINT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_document_version_document FOREIGN KEY (document_id) REFERENCES documents(document_id) ON DELETE CASCADE,
  CONSTRAINT fk_document_version_user FOREIGN KEY (created_by) REFERENCES users(user_id) ON DELETE SET NULL,
  UNIQUE KEY uq_document_version_number (document_id, version_number),
  UNIQUE KEY uq_document_version_path (document_id, source_path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
