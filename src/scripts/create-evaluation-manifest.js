const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function main() {
  const directory = process.argv[2];
  if (!directory) throw new Error("Cần đường dẫn thư mục của lần đánh giá.");
  const runDir = path.resolve(directory);
  const allowed = path.resolve(path.dirname(config.paths.evaluation), "runs");
  if (!runDir.startsWith(allowed + path.sep)) throw new Error("Thư mục đánh giá không hợp lệ.");
  const resultFile = path.join(runDir, "results.json");
  const results = JSON.parse(fs.readFileSync(resultFile, "utf8"));
  if (!results.complete || results.evaluated_count !== results.target_count) throw new Error("Lần đánh giá chưa hoàn thành.");
  const datasets = { dev: "data/generated/rag-dev.json", test: "data/generated/rag-test.json", "test-v2": "data/generated/rag-test-v2.json" };
  if (!datasets[results.dataset]) throw new Error("Không xác định được bộ dữ liệu thực nghiệm.");
  const sources = ["src/scripts/evaluate-generation.js", "src/services/llm-service.js", "src/services/rag-service.js", "src/services/embedding-service.js", "src/lib/metrics.js", datasets[results.dataset], "data/vector-store/index.json"];
  const index = JSON.parse(fs.readFileSync(config.paths.vectorIndex, "utf8"));
  for (const source of new Set(index.chunks.map(chunk => chunk.metadata.source))) sources.push(source);
  const files = sources.map(source => ({ path: source, sha256: sha256(path.join(config.projectRoot, source)) }));
  const manifest = { created_at: new Date().toISOString(), note: "Mã băm cho dữ liệu và mã nguồn được sử dụng trong lần chạy; không chứa mật khẩu hoặc khóa API.",
    results_sha256: sha256(resultFile), manual_template_sha256: sha256(path.join(runDir, "manual-evaluation.csv")), files };
  const target = path.join(runDir, "manifest.json");
  fs.writeFileSync(target, `${JSON.stringify(manifest, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  console.log(`Đã tạo: ${target}`);
}
try { main(); } catch (error) { console.error(error.message); process.exitCode = 1; }
