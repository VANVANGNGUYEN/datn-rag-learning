const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const config = require("../config");
const { groundedness, tokenF1 } = require("../lib/metrics");
const { readJson } = require("../services/document-service");
const { buildContext, requestLlm } = require("../services/llm-service");
const { createRagService } = require("../services/rag-service");

function parseLimit(values, total) {
  const limitIndex = values.indexOf("--limit");
  if (limitIndex === -1) return total;
  const limit = Number(values[limitIndex + 1]);
  if (!Number.isInteger(limit) || limit < 1) {
    throw new Error("--limit phải là số nguyên dương.");
  }
  return Math.min(limit, total);
}

function parseOffset(values, total) {
  const index = values.indexOf("--offset");
  if (index === -1) return 0;
  const offset = Number(values[index + 1]);
  if (!Number.isInteger(offset) || offset < 0 || offset >= total) {
    throw new Error("--offset phải là số nguyên từ 0 đến số câu trừ 1.");
  }
  return offset;
}

function average(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function csvValue(value) {
  const text = value == null ? "" : String(value);
  return `"${text.replace(/"/g, '""')}"`;
}

function writeOutputs(results, targetCount, startedAt, runDir, datasetName, scope, courseCode, allowedByTopic, offset, complete = false) {
  const baselineRows = results.map(item => item.baseline);
  const ragRows = results.map(item => item.rag);
  const output = {
    experiment_name: `baseline-vs-rag-${startedAt.replace(/[:.]/g, "-")}`,
    started_at: startedAt,
    completed_at: new Date().toISOString(),
    dataset: datasetName,
    evaluated_count: results.length,
    target_count: targetCount,
    dataset_offset: offset,
    complete,
    configuration: {
      top_k: config.topK,
      chunk_size: config.chunkSize,
      chunk_overlap: config.chunkOverlap,
      embedding_provider: config.embedding.provider,
      embedding_model: config.embedding.model,
      llm_model: config.llm.model,
      temperature: config.llm.provider === "gemini" ? config.gemini.temperature : null,
      min_similarity: config.minSimilarity,
      retrieval_scope: scope,
      same_system_prompt: true,
      course_code: courseCode || null,
      allowed_sources_by_topic: allowedByTopic ? Object.fromEntries(allowedByTopic) : null,
      scope_note: scope === "course-topic" ? "Lọc theo chủ đề và các tài liệu đã lập chỉ mục của khóa học trong MySQL, tương ứng phạm vi của website." : scope === "topic" ? "Lọc theo topic trong chỉ mục; chưa đối chiếu danh sách tài liệu được cấp quyền trong MySQL như website." : "Không giới hạn chủ đề."
    },
    summary: {
      baseline_average_token_f1: Number(average(baselineRows.map(row => row.token_f1)).toFixed(6)),
      rag_average_token_f1: Number(average(ragRows.map(row => row.token_f1)).toFixed(6)),
      rag_average_groundedness: Number(average(ragRows.map(row => row.groundedness)).toFixed(6)),
      baseline_average_response_ms: Math.round(average(baselineRows.map(row => row.response_time_ms))),
      rag_average_response_ms: Math.round(average(ragRows.map(row => row.response_time_ms))),
      retrieval_hit_at_k: Number(average(ragRows.map(row => row.retrieval_hit ? 1 : 0)).toFixed(4)),
      retrieval_mrr: Number(average(ragRows.map(row => row.retrieval_rank ? 1 / row.retrieval_rank : 0)).toFixed(4)),
      no_context_count: ragRows.filter(row => row.mode === "no-context").length
    },
    metric_note: "Token F1 và groundedness là chỉ số trùng từ tự động; không phải tỷ lệ trả lời đúng hay kết luận bám nguồn. Cần chấm thủ công.",
    results
  };

  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(
    path.join(runDir, "results.json"),
    `${JSON.stringify(output, null, 2)}\n`,
    "utf8"
  );

  const header = [
    "test_id", "mode", "question", "generated_answer", "gold_answer", "gold_source",
    "token_f1", "groundedness", "response_time_ms", "manual_correctness_0_2",
    "manual_groundedness_0_2", "manual_completeness_0_2", "manual_note"
  ];
  const lines = [header.map(csvValue).join(",")];
  for (const item of results) {
    for (const mode of ["baseline", "rag"]) {
      const row = item[mode];
      lines.push([
        item.test_id, mode, item.question, row.answer, item.gold_answer, item.gold_source,
        row.token_f1, row.groundedness ?? "", row.response_time_ms, "", "", "", ""
      ].map(csvValue).join(","));
    }
  }
  // Phiếu tạm giúp đối chiếu cả khi một lượt bị gián đoạn; không ghi đè phiếu chính thức.
  const csvPath = path.join(runDir, complete ? "manual-evaluation.csv" : "manual-evaluation-pending.csv");
  fs.writeFileSync(csvPath, `${lines.join("\n")}\n`, { encoding: "utf8", flag: complete ? "wx" : "w" });
  return output;
}

async function main() {
  if (!["api", "gemini"].includes(config.embedding.provider)) {
    throw new Error("Thực nghiệm cần embedding API hoặc Gemini.");
  }
  if (config.llm.provider === "gemini" && (!config.gemini.apiKey || !config.gemini.generationModel)) {
    throw new Error("Thiếu cấu hình Gemini trong .env.");
  }
  if (config.llm.provider !== "gemini" && (!config.llm.apiUrl || !config.llm.apiKey || !config.llm.model)) {
    throw new Error("Thiếu LLM_API_URL, LLM_API_KEY hoặc LLM_MODEL trong .env.");
  }

  const args = process.argv.slice(2);
  const datasetIndex = args.indexOf("--dataset");
  const datasetName = datasetIndex === -1 ? "test" : args[datasetIndex + 1];
  if (!["dev", "test", "test-v2"].includes(datasetName)) throw new Error("--dataset chỉ nhận dev, test hoặc test-v2.");
  const scopeIndex = args.indexOf("--scope");
  const scope = scopeIndex === -1 ? "all" : args[scopeIndex + 1];
  if (!["all", "topic", "course-topic"].includes(scope)) throw new Error("--scope chỉ nhận all, topic hoặc course-topic.");
  const courseIndex = args.indexOf("--course-code");
  const courseCode = courseIndex === -1 ? "" : String(args[courseIndex + 1] || "").trim();
  if (scope === "course-topic" && !courseCode) throw new Error("Cần --course-code khi chọn --scope course-topic.");
  const datasetFile = datasetName === "dev" ? config.paths.ragDev : datasetName === "test-v2" ? path.join(config.projectRoot, "data", "generated", "rag-test-v2.json") : config.paths.ragTest;
  const dataset = readJson(datasetFile);
  let allowedByTopic = null;
  if (scope === "course-topic") {
    const { pool } = require("../db");
    try {
      const [[course]] = await pool.execute("SELECT course_id FROM courses WHERE course_code = ?", [courseCode]);
      if (!course) throw new Error("Không tìm thấy khóa học cho thực nghiệm.");
      const [documents] = await pool.execute(`SELECT t.slug, d.source_path AS sourcePath FROM topics t
        JOIN documents d ON d.topic_id = t.topic_id AND d.course_id = t.course_id
        WHERE t.course_id = ? AND d.indexing_status = 'indexed'`, [course.course_id]);
      allowedByTopic = new Map();
      for (const document of documents) {
        if (!allowedByTopic.has(document.slug)) allowedByTopic.set(document.slug, []);
        allowedByTopic.get(document.slug).push(document.sourcePath.replace(/\\/g, "/"));
      }
    } finally { await pool.end(); }
  }
  const offset = parseOffset(args, dataset.length);
  const limit = parseLimit(args, dataset.length - offset);
  const selectedItems = dataset.slice(offset, offset + limit);
  const ragService = createRagService(config);
  const results = [];
  const startedAt = new Date().toISOString();
  const runDir = path.join(path.dirname(config.paths.generationEvaluation), "runs", `${datasetName}-${startedAt.replace(/[:.]/g, "-")}-${crypto.randomBytes(3).toString("hex")}`);

  for (const [index, item] of selectedItems.entries()) {
    console.log(`[${index + 1}/${limit}] ${item.test_id}`);

    const baselineStarted = Date.now();
    const baselineAnswer = await requestLlm(
      item.question,
      "",
      config.llm,
      { useContext: false, comparison: true }
    );
    const baselineTime = Date.now() - baselineStarted;

    const ragStarted = Date.now();
    const allowedSources = allowedByTopic?.get(item.topic) || [];
    const retrieved = scope === "course-topic" && !allowedSources.length ? [] : await ragService.retrieve(item.question, {
      topK: config.topK, ...(scope === "all" ? {} : { topicId: item.topic }),
      ...(scope === "course-topic" ? { allowedSources } : {})
    });
    const relevant = retrieved.filter(chunk => chunk.score >= config.minSimilarity);
    const context = buildContext(relevant);
    const ragAnswer = relevant.length ? await requestLlm(
      item.question,
      context,
      config.llm,
      { useContext: true, comparison: true }
    ) : "Không tìm thấy nội dung đủ liên quan trong học liệu hiện có.";
    const ragTime = Date.now() - ragStarted;
    const rankIndex = retrieved.findIndex(chunk => chunk.metadata.source === item.gold_source);

    results.push({
      test_id: item.test_id,
      topic: item.topic,
      question: item.question,
      gold_answer: item.gold_answer,
      gold_source: item.gold_source,
      baseline: {
        answer: baselineAnswer,
        response_time_ms: baselineTime,
        token_f1: Number(tokenF1(baselineAnswer, item.gold_answer).toFixed(6))
      },
      rag: {
        answer: ragAnswer,
        response_time_ms: ragTime,
        token_f1: Number(tokenF1(ragAnswer, item.gold_answer).toFixed(6)),
        groundedness: relevant.length ? Number(groundedness(ragAnswer, context).toFixed(6)) : 0,
        mode: relevant.length ? "llm-rag" : "no-context",
        retrieval_hit: rankIndex !== -1,
        retrieval_rank: rankIndex === -1 ? null : rankIndex + 1,
        all_retrieved_sources: retrieved.map((chunk, position) => ({ position: position + 1, source: chunk.metadata.source, heading: chunk.metadata.heading, score: Number(chunk.score.toFixed(6)) })),
        retrieved_sources: relevant.map((chunk, position) => ({
          position: position + 1,
          source: chunk.metadata.source,
          heading: chunk.metadata.heading,
          score: Number(chunk.score.toFixed(6))
        }))
      }
    });

    writeOutputs(results, limit, startedAt, runDir, datasetName, scope, courseCode, allowedByTopic, offset);
  }

  const output = writeOutputs(results, limit, startedAt, runDir, datasetName, scope, courseCode, allowedByTopic, offset, true);
  console.log("Thực nghiệm hoàn tất.");
  console.log(`- Baseline token F1: ${output.summary.baseline_average_token_f1}`);
  console.log(`- RAG token F1: ${output.summary.rag_average_token_f1}`);
  console.log(`- RAG groundedness: ${output.summary.rag_average_groundedness}`);
  console.log(`- Hit@${config.topK}: ${output.summary.retrieval_hit_at_k}`);
  console.log(`- Kết quả JSON: ${path.join(runDir, "results.json")}`);
  console.log(`- Phiếu chấm thủ công: ${path.join(runDir, "manual-evaluation.csv")}`);
}

if (require.main === module) {
  main().catch(error => {
    console.error(`Thực nghiệm sinh câu trả lời thất bại: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { parseLimit, parseOffset };
