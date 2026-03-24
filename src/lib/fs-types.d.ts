// File System Access API — not yet in TypeScript's lib.dom
// https://wicg.github.io/file-system-access/

interface FileSystemHandlePermissionDescriptor {
	mode?: 'read' | 'readwrite';
}

interface FileSystemDirectoryHandle {
	values(): AsyncIterableIterator<FileSystemDirectoryHandle | FileSystemFileHandle>;
	queryPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
	requestPermission(descriptor?: FileSystemHandlePermissionDescriptor): Promise<PermissionState>;
}

interface Window {
	showDirectoryPicker(options?: { mode?: 'read' | 'readwrite' }): Promise<FileSystemDirectoryHandle>;
}
