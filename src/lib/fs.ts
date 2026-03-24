import { db, type FileRecord } from './db';
import { parseWikiLinks, resolveTarget, extractTags } from './utils/wikilinks';

export function isFileSystemAccessSupported(): boolean {
	return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function openVault(): Promise<FileSystemDirectoryHandle> {
	const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
	await db.vaultHandle.put({ id: 1, handle, name: handle.name });
	return handle;
}

export type RestoreResult =
	| { status: 'granted'; handle: FileSystemDirectoryHandle }
	| { status: 'prompt'; handle: FileSystemDirectoryHandle }
	| { status: 'none' };

export async function restoreVault(): Promise<RestoreResult> {
	const record = await db.vaultHandle.get(1);
	if (!record) return { status: 'none' };

	const perm = await record.handle.queryPermission({ mode: 'readwrite' });
	if (perm === 'granted') {
		return { status: 'granted', handle: record.handle };
	}
	// 'prompt' — needs user gesture to request permission
	return { status: 'prompt', handle: record.handle };
}

export async function requestPermission(
	handle: FileSystemDirectoryHandle
): Promise<boolean> {
	const result = await handle.requestPermission({ mode: 'readwrite' });
	return result === 'granted';
}

interface FileEntry {
	path: string;
	handle: FileSystemFileHandle;
}

export async function walkVault(
	dirHandle: FileSystemDirectoryHandle,
	basePath = ''
): Promise<FileEntry[]> {
	const entries: FileEntry[] = [];

	for await (const entry of dirHandle.values()) {
		const entryPath = basePath ? `${basePath}/${entry.name}` : entry.name;

		// Skip hidden files/folders
		if (entry.name.startsWith('.')) continue;

		if (entry.kind === 'directory') {
			const subDir = await dirHandle.getDirectoryHandle(entry.name);
			const subEntries = await walkVault(subDir, entryPath);
			entries.push(...subEntries);
		} else if (entry.kind === 'file' && entry.name.endsWith('.md')) {
			const fileHandle = await dirHandle.getFileHandle(entry.name);
			entries.push({ path: entryPath, handle: fileHandle });
		}
	}

	return entries;
}

async function navigateToDir(
	root: FileSystemDirectoryHandle,
	segments: string[],
	create = false
): Promise<FileSystemDirectoryHandle> {
	let current = root;
	for (const seg of segments) {
		current = await current.getDirectoryHandle(seg, { create });
	}
	return current;
}

export async function readFile(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<string> {
	const parts = path.split('/');
	const fileName = parts.pop()!;
	const dir = await navigateToDir(root, parts);
	const fileHandle = await dir.getFileHandle(fileName);
	const file = await fileHandle.getFile();
	return file.text();
}

export async function writeFile(
	root: FileSystemDirectoryHandle,
	path: string,
	content: string
): Promise<void> {
	const parts = path.split('/');
	const fileName = parts.pop()!;
	const dir = await navigateToDir(root, parts, true);
	const fileHandle = await dir.getFileHandle(fileName, { create: true });
	const writable = await fileHandle.createWritable();
	await writable.write(content);
	await writable.close();
}

export async function createFile(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<void> {
	await writeFile(root, path, '');
}

export async function deleteFile(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<void> {
	const parts = path.split('/');
	const fileName = parts.pop()!;
	const dir = await navigateToDir(root, parts);
	await dir.removeEntry(fileName);
}

export async function renameFile(
	root: FileSystemDirectoryHandle,
	oldPath: string,
	newPath: string
): Promise<void> {
	const content = await readFile(root, oldPath);
	await writeFile(root, newPath, content);
	await deleteFile(root, oldPath);
}

export async function createFolder(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<void> {
	await navigateToDir(root, path.split('/'), true);
}

export async function deleteFolder(
	root: FileSystemDirectoryHandle,
	path: string
): Promise<void> {
	const parts = path.split('/');
	const folderName = parts.pop()!;
	const parent = parts.length > 0 ? await navigateToDir(root, parts) : root;
	await parent.removeEntry(folderName, { recursive: true });
}

export async function renameFolder(
	root: FileSystemDirectoryHandle,
	oldPath: string,
	newPath: string
): Promise<void> {
	const oldDir = await navigateToDir(root, oldPath.split('/'));
	const entries = await walkVault(oldDir, '');
	for (const entry of entries) {
		const srcPath = oldPath + '/' + entry.path;
		const dstPath = newPath + '/' + entry.path;
		await renameFile(root, srcPath, dstPath);
	}
	await deleteFolder(root, oldPath);
}

export async function readProjectSettings(
	root: FileSystemDirectoryHandle
): Promise<Record<string, unknown> | null> {
	try {
		const content = await readFile(root, '.vnote');
		return JSON.parse(content);
	} catch {
		return null;
	}
}

export async function writeProjectSettings(
	root: FileSystemDirectoryHandle,
	data: Record<string, unknown>
): Promise<void> {
	await writeFile(root, '.vnote', JSON.stringify(data, null, 2));
}

export async function syncVault(
	root: FileSystemDirectoryHandle
): Promise<FileRecord[]> {
	const entries = await walkVault(root);
	const allPaths = entries.map((e) => e.path);
	const records: FileRecord[] = [];

	for (const entry of entries) {
		const file = await entry.handle.getFile();
		const body = await file.text();

		// Extract title: first # heading or filename
		const headingMatch = body.match(/^#\s+(.+)$/m);
		const title = headingMatch
			? headingMatch[1].trim()
			: entry.path.split('/').pop()!.replace(/\.md$/, '');

		const wikilinks = parseWikiLinks(body);
		const links = wikilinks
			.map((wl) => resolveTarget(wl.target, allPaths))
			.filter((l): l is string => l !== null);

		const tags = extractTags(body);

		const record: FileRecord = {
			path: entry.path,
			title,
			body,
			links: [...new Set(links)],
			tags,
			modified: file.lastModified
		};

		records.push(record);
	}

	// Upsert all records
	await db.files.bulkPut(records);

	// Remove stale entries
	const pathSet = new Set(allPaths);
	const existing = await db.files.toArray();
	const stale = existing.filter((r) => !pathSet.has(r.path));
	if (stale.length > 0) {
		await db.files.bulkDelete(stale.map((r) => r.path));
	}

	return records;
}
