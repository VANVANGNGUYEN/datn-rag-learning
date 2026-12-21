-- Nhật ký thao tác quan trọng; không lưu mật khẩu hoặc nội dung yêu cầu.
USE datn_learning;
CREATE TABLE IF NOT EXISTS audit_logs (
 audit_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
 actor_id BIGINT UNSIGNED NULL,
 actor_role ENUM('student','teacher','admin') NOT NULL,
 action VARCHAR(60) NOT NULL,
 resource_type VARCHAR(40) NOT NULL,
 resource_id BIGINT UNSIGNED NULL,
 result ENUM('success','failure') NOT NULL,
 http_status SMALLINT UNSIGNED NOT NULL,
 created_at DATETIME NOT NULL,
 CONSTRAINT fk_audit_actor FOREIGN KEY(actor_id) REFERENCES users(user_id) ON DELETE SET NULL,
 INDEX idx_audit_time(created_at,audit_id),
 INDEX idx_audit_actor(actor_id,created_at),
 INDEX idx_audit_action(action,created_at)
) ENGINE=InnoDB;
