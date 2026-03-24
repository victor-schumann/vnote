import Dexie, { type EntityTable } from 'dexie';

export interface FileRecord {
	path: string;
	title: string;
	body: string;
	links: string[];
	tags: string[];
	modified: number;
}

export interface VaultHandleRecord {
	id: number;
	handle: FileSystemDirectoryHandle;
	name: string;
}

export interface SettingRecord {
	key: string;
	value: unknown;
}

class VaultDB extends Dexie {
	vaultHandle!: EntityTable<VaultHandleRecord, 'id'>;
	files!: EntityTable<FileRecord, 'path'>;
	settings!: EntityTable<SettingRecord, 'key'>;

	constructor() {
		super('vault');
		this.version(1).stores({
			vaultHandle: 'id',
			files: 'path, title, *tags, modified',
			settings: 'key'
		});
	}
}

export const db = new VaultDB();
