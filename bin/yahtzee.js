#!/usr/bin/env node
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createServer } from "node:net";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const configPath = resolve(packageRoot, "bin", "server-config.json");
const require = createRequire(import.meta.url);

function parseArgs(args) {
	let port =
		process.env.PORT === undefined ? undefined : Number(process.env.PORT);
	let openBrowser = true;

	for (let index = 0; index < args.length; index += 1) {
		const arg = args[index];
		if (arg === "--port") {
			port = Number(args[index + 1]);
			index += 1;
		} else if (arg === "--no-open") {
			openBrowser = false;
		} else if (arg === "--help" || arg === "-h") {
			console.log("Usage: yahtzee [--port <port>] [--no-open]");
			process.exit(0);
		} else {
			console.error(`Unknown option: ${arg}`);
			console.error('Run "yahtzee --help" for usage.');
			process.exit(1);
		}
	}

	if (
		port !== undefined &&
		(!Number.isInteger(port) || port < 0 || port > 65_535)
	) {
		console.error("Port must be an integer between 0 and 65535.");
		process.exit(1);
	}

	return { port, openBrowser };
}

function probePort(port) {
	return new Promise((resolvePort, reject) => {
		const probe = createServer();
		probe.once("error", reject);
		probe.listen(port, () => {
			const address = probe.address();
			if (!address || typeof address === "string") {
				probe.close();
				reject(new Error("Could not determine an available local port."));
				return;
			}

			probe.close((error) => {
				if (error) reject(error);
				else resolvePort(address.port);
			});
		});
	});
}

async function selectPort(requestedPort) {
	if (requestedPort !== undefined && requestedPort !== 0) return requestedPort;

	try {
		return await probePort(8000);
	} catch (error) {
		if (error.code !== "EADDRINUSE") throw error;
		return probePort(0);
	}
}

function openBrowser(url) {
	let command;
	if (process.platform === "win32") {
		command = "rundll32.exe";
	} else if (process.platform === "darwin") {
		command = "open";
	} else {
		command = "xdg-open";
	}
	const args =
		process.platform === "win32" ? ["url.dll,FileProtocolHandler", url] : [url];
	const opener = spawn(command, args, { detached: true, stdio: "ignore" });
	opener.on("error", (error) => {
		console.warn(`Could not open a browser automatically: ${error.message}`);
		console.info(`Open ${url} in your browser.`);
	});
	opener.unref();
}

async function main() {
	const { port: requestedPort, openBrowser: shouldOpenBrowser } = parseArgs(
		process.argv.slice(2),
	);
	const port = await selectPort(requestedPort);
	const proxyEntry = require.resolve("@lopatnov/express-reverse-proxy");
	const proxy = spawn(process.execPath, [proxyEntry, "--config", configPath], {
		cwd: resolve(packageRoot, "bin"),
		env: { ...process.env, PORT: String(port) },
		stdio: ["inherit", "pipe", "inherit"],
	});
	let output = "";
	let browserOpened = false;

	proxy.stdout.on("data", (chunk) => {
		process.stdout.write(chunk);
		output = (output + chunk.toString()).slice(-2048);
		if (
			!browserOpened &&
			output.includes(`[listen] http://localhost:${port}`)
		) {
			browserOpened = true;
			if (shouldOpenBrowser) openBrowser(`http://localhost:${port}`);
		}
	});

	proxy.on("error", (error) => {
		console.error(`Could not start express-reverse-proxy: ${error.message}`);
		process.exitCode = 1;
	});

	proxy.on("exit", (code, signal) => {
		if (signal) {
			console.error(`express-reverse-proxy stopped by ${signal}.`);
		}
		process.exitCode = code ?? 1;
	});

	for (const signal of ["SIGINT", "SIGTERM"]) {
		process.on(signal, () => proxy.kill(signal));
	}
}

try {
	await main();
} catch (error) {
	console.error(`Could not start Yahtzee: ${error.message}`);
	process.exitCode = 1;
}
