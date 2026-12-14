import React, { useState } from 'react';
import {
  X,
  HardDrive,
  Folder,
  FileCode,
  ShieldCheck,
  CheckCircle2,
  RefreshCw,
  Zap,
  ArrowRight,
  Database,
  Lock,
  Layers
} from 'lucide-react';

interface OpenVikingFileExplorerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const OpenVikingFileExplorer: React.FC<OpenVikingFileExplorerProps> = ({
  isOpen,
  onClose
}) => {
  const [selectedVfsNode, setSelectedVfsNode] = useState<string>('/vfs/mempalace/embeddings_768d.bin');
  const [selectedRealNode, setSelectedRealNode] = useState<string>('/workspace/knowledge/agent_context.json');
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<string>('SYNCED // DMA 0.82ms');

  const vfsTree = [
    {
      name: '/vfs',
      type: 'root',
      children: [
        {
          name: 'mempalace',
          type: 'folder',
          children: [
            { name: 'embeddings_768d.bin', size: '1.82 GB', proof: 'Z3 SAT', tag: 'DENSE_VECTOR' },
            { name: 'context_graph.jsonld', size: '420 MB', proof: 'SHA256 ✓', tag: 'KNOWLEDGE_GRAPH' },
            { name: 'ouroboros_state.ssm', size: '48 KB', proof: '1.58-BIT', tag: 'RECURRENT_STATE' }
          ]
        },
        {
          name: 'refractions',
          type: 'folder',
          children: [
            { name: 'sir_codex_cartridge.v1', size: '14 MB', proof: 'SIGNED', tag: 'WASI_EXEC' },
            { name: 'lady_mnemosyne.v1', size: '28 MB', proof: 'SIGNED', tag: 'MEMORY_CORE' },
            { name: 'merlin_alpha.v1', size: '36 MB', proof: 'SIGNED', tag: 'SYSTEM2_CORE' }
          ]
        },
        {
          name: 'receipts',
          type: 'folder',
          children: [
            { name: 'wal2_immutable_chain.db', size: '84 MB', proof: 'APPEND_ONLY', tag: 'AUDIT_LEDGER' },
            { name: 'provenance_root.seal', size: '512 B', proof: 'ED25519', tag: 'AUTHORITY_ROOT' }
          ]
        }
      ]
    }
  ];

  const realFiles = [
    {
      folder: '/workspace/knowledge',
      files: [
        { name: 'agent_context.json', size: '142 KB', modified: '2m ago' },
        { name: 'system_instructions.md', size: '18 KB', modified: '1h ago' },
        { name: 'PROVENANCE_LEDGER.md', size: '890 KB', modified: 'Just now' }
      ]
    },
    {
      folder: '/workspace/scratch',
      files: [
        { name: 'transient_ast_diff.patch', size: '4 KB', modified: '10s ago' },
        { name: 'z3_proof_obligations.smt2', size: '64 KB', modified: '5s ago' }
      ]
    },
    {
      folder: '/.agent',
      files: [
        { name: 'governance.yaml', size: '8 KB', modified: 'Yesterday' },
        { name: 'vps-hub-capacity.yaml', size: '12 KB', modified: '3h ago' }
      ]
    }
  ];

  const handleForceSync = () => {
    setIsSyncing(true);
    setSyncStatus('ACQUIRING MEMFD_CREATE LOCKS...');
    setTimeout(() => {
      setIsSyncing(false);
      setSyncStatus('SYNCED // DMA 0.74ms');
    }, 600);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[170] flex items-center justify-center bg-black/85 backdrop-blur-md p-2 sm:p-6 animate-in fade-in duration-200 font-mono">
      <div className="bg-[#050507] border-2 border-[#34d399] w-full max-w-5xl max-h-[92vh] overflow-y-auto shadow-[0_0_50px_rgba(52,211,153,0.25)] flex flex-col relative">
        {/* Header */}
        <div className="flex items-center justify-between p-3 sm:p-4 border-b border-[#2a2a35] bg-[#0d0d11] shrink-0 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="p-2 bg-[#34d399]/20 border border-[#34d399]/50 text-[#34d399] shrink-0">
              <HardDrive className="w-5 h-5 text-[#34d399]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2">
                <h2 className="text-sm sm:text-lg font-bold text-white tracking-wider truncate">
                  OPEN VIKING VFS
                </h2>
                <span className="text-[9px] sm:text-[10px] px-1.5 py-0.5 bg-[#34d399]/20 border border-[#34d399]/40 text-[#34d399] font-bold shrink-0">
                  VFS ⇄ NVMe
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Semantic Memory ⇄ Bare-Metal Physical Storage
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors active:scale-95 shrink-0"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Golden Conduits Sync Ribbon (Section 6.3) */}
        <div className="bg-[#091428] border-b border-[#2a2a35] px-4 py-2 flex flex-wrap items-center justify-between text-xs gap-3">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-[#d4af37] animate-ping" />
            <span className="text-[#d4af37] font-bold">GOLDEN CONDUIT STATUS:</span>
            <span className="text-white font-mono">{syncStatus}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-slate-400 text-[11px]">memfd_create zero-copy IPC</span>
            <button
              onClick={handleForceSync}
              disabled={isSyncing}
              className="px-2.5 py-1 bg-[#d4af37] hover:bg-[#c29e2f] text-black font-bold text-xs flex items-center gap-1 transition-all active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>ATTEST SYNC</span>
            </button>
          </div>
        </div>

        {/* Split Screen Grids (Section 6.3) */}
        <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs overflow-y-auto max-h-[75vh]">
          {/* Left Grid: Open Viking VFS */}
          <div className="bg-[#0d0d11] border border-[#34d399]/40 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#2a2a35] pb-2">
              <span className="text-[11px] font-bold text-[#34d399] uppercase tracking-wider flex items-center gap-1.5">
                <Folder className="w-3.5 h-3.5 text-[#34d399]" />
                OPEN VIKING VFS (vfs://*)
              </span>
              <span className="text-[10px] text-slate-400 font-mono">ATT: SHA256 ✓</span>
            </div>

            <div className="space-y-3 pt-1">
              {vfsTree[0].children.map(folder => (
                <div key={folder.name} className="space-y-1">
                  <div className="text-slate-300 font-bold flex items-center gap-1.5 text-[11px]">
                    <span className="text-[#34d399]">▾</span> /vfs/{folder.name}
                  </div>
                  <div className="pl-4 space-y-1">
                    {folder.children.map(file => {
                      const filePath = `/vfs/${folder.name}/${file.name}`;
                      const isSelected = selectedVfsNode === filePath;
                      return (
                        <button
                          key={file.name}
                          onClick={() => setSelectedVfsNode(filePath)}
                          className={`w-full p-2 text-left border flex items-center justify-between transition-all ${
                            isSelected
                              ? 'bg-[#34d399]/15 border-[#34d399] text-white shadow-[0_0_10px_rgba(52,211,153,0.2)]'
                              : 'bg-[#050507] border-[#2a2a35] text-slate-400 hover:text-white hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <FileCode className="w-3.5 h-3.5 text-[#34d399]" />
                            <span className="font-mono text-xs">{file.name}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="text-slate-500 font-mono">{file.size}</span>
                            <span className="px-1.5 py-0.5 bg-slate-900 border border-slate-700 text-[#d4af37] font-bold">
                              {file.proof}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 bg-[#050507] border border-[#2a2a35] text-[10px] space-y-1 text-slate-400">
              <span className="text-white font-bold block">SELECTED SLAB: {selectedVfsNode}</span>
              <p>Locked in memory space. Pinned across container lifecycles via Isomorphic FileTree Law.</p>
            </div>
          </div>

          {/* Right Grid: Real File Storage (Physical NVMe) */}
          <div className="bg-[#0d0d11] border border-cyan-500/40 p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-[#2a2a35] pb-2">
              <span className="text-[11px] font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                <HardDrive className="w-3.5 h-3.5 text-cyan-400" />
                REAL FILE STORAGE (NVMe EXT4)
              </span>
              <span className="text-[10px] text-slate-400 font-mono">/dev/vda1 on /</span>
            </div>

            <div className="space-y-4 pt-1">
              {realFiles.map(group => (
                <div key={group.folder} className="space-y-1">
                  <div className="text-slate-300 font-bold flex items-center gap-1.5 text-[11px]">
                    <span className="text-cyan-400">▾</span> {group.folder}
                  </div>
                  <div className="pl-4 space-y-1">
                    {group.files.map(file => {
                      const fullPath = `${group.folder}/${file.name}`;
                      const isSelected = selectedRealNode === fullPath;
                      return (
                        <button
                          key={file.name}
                          onClick={() => setSelectedRealNode(fullPath)}
                          className={`w-full p-2 text-left border flex items-center justify-between transition-all ${
                            isSelected
                              ? 'bg-cyan-950/40 border-cyan-400 text-white shadow-[0_0_10px_rgba(6,182,212,0.2)]'
                              : 'bg-[#050507] border-[#2a2a35] text-slate-400 hover:text-white hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <FileCode className="w-3.5 h-3.5 text-cyan-400" />
                            <span className="font-mono text-xs">{file.name}</span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="text-slate-500 font-mono">{file.size}</span>
                            <span className="text-slate-400 font-mono">{file.modified}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="p-3 bg-[#050507] border border-[#2a2a35] text-[10px] space-y-1 text-slate-400">
              <span className="text-white font-bold block">PHYSICAL PATH: {selectedRealNode}</span>
              <p>Direct POSIX file descriptor on InterServer bare-metal storage node.</p>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[#2a2a35] bg-[#0d0d11] flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Isomorphic FileTree Law active: VFS structural drift Δth = 0.000% (Zero Drift Verified).
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-[#34d399] hover:bg-[#2cb884] text-black font-bold text-xs"
          >
            CLOSE EXPLORER
          </button>
        </div>
      </div>
    </div>
  );
};
