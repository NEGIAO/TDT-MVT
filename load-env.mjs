// load-env.mjs
// 极简 .env 加载器（零依赖）。
//
// 为什么需要：README 一直写着 `cp .env.example .env` 再 `npm start`，
// 但 Node.js 不会自动读取 .env（除非用 --env-file，且 Node 18 不支持），
// 于是按文档操作后所有变量都不生效，排查起来非常隐蔽。
//
// 约定：
//   - 已存在的 process.env 优先，不覆盖（systemd / docker / shell 显式传入的更可信）；
//   - 只支持 KEY=VALUE、# 注释、可选引号；不处理多行值与变量插值；
//   - 文件不存在时静默跳过（生产环境通常直接注入环境变量）。
//
// 注意：本模块必须作为 server.mjs 的**第一个 import**，
// 因为 mvt_codec.mjs 在模块顶层就会读取 process.env（ESM 导入会先于主体执行）。
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = process.env.ENV_FILE || path.join(__dirname, '.env');

try {
	if (fs.existsSync(envPath)) {
		const text = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, ''); // 去掉 Windows 记事本可能写入的 BOM
		for (const rawLine of text.split(/\r?\n/)) {
			const line = rawLine.trim();
			if (!line || line.startsWith('#')) continue;
			const eq = line.indexOf('=');
			if (eq <= 0) continue;
			const key = line.slice(0, eq).trim();
			let value = line.slice(eq + 1).trim();
			const quoted =
				(value.startsWith('"') && value.endsWith('"')) ||
				(value.startsWith("'") && value.endsWith("'"));
			if (quoted) {
				value = value.slice(1, -1);
			} else {
				// 未加引号时支持行内注释：KEY=value # 说明
				// （加引号的值一律原样保留，注释符视为值的一部分）
				const hash = value.search(/\s#/);
				if (hash >= 0) value = value.slice(0, hash).trim();
			}
			if (key && !(key in process.env)) process.env[key] = value;
		}
	}
} catch (err) {
	// 读不到 .env 不应阻断启动：生产环境通常用 systemd/docker 注入变量
	console.warn('[Env] 读取 .env 失败，忽略:', err.message);
}
