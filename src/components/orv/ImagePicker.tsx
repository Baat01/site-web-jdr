import React, { useRef, useState } from 'react';
import { Image as ImageIcon, Link2, Loader2, Trash2, Upload } from 'lucide-react';
import { uploadJdrImage } from '../../lib/imageUpload';
import { resolveAssetUrl } from '../../lib/supabase';

interface ImagePickerProps {
  value: string | null | undefined;
  onChange: (nextUrl: string | null) => void;
  folder: 'students' | 'top10' | 'codex' | 'avatars' | 'book-covers';
  label?: string;
}

export function ImagePicker({
  value,
  onChange,
  folder,
  label = 'Illustration / Portrait',
}: ImagePickerProps) {
  const [mode, setMode] = useState<'upload' | 'url'>('upload');
  const [urlDraft, setUrlDraft] = useState<string>(value && /^https?:\/\//i.test(value) ? value : '');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploading(true);
    try {
      const publicUrl = await uploadJdrImage(file, folder);
      onChange(publicUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur lors de l'envoi de l'image.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const applyUrl = () => {
    setError(null);
    const trimmed = urlDraft.trim();
    if (!trimmed) {
      onChange(null);
      return;
    }
    if (!/^https?:\/\/.+/i.test(trimmed)) {
      setError("L'URL doit commencer par http:// ou https://");
      return;
    }
    onChange(trimmed);
  };

  return (
    <div className="space-y-3 rounded-lg border border-sky-400/20 bg-[#040a1a]/70 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-display text-xs font-semibold uppercase tracking-wider text-sky-300">
          {label}
        </span>
        <div className="flex rounded-md border border-sky-400/20 bg-slate-950/80 p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-display transition ${
              mode === 'upload'
                ? 'bg-orv-cyan/20 text-cyan-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Upload className="h-3.5 w-3.5" />
            Fichier local
          </button>
          <button
            type="button"
            onClick={() => setMode('url')}
            className={`flex items-center gap-1.5 rounded px-2.5 py-1 font-display transition ${
              mode === 'url'
                ? 'bg-orv-cyan/20 text-cyan-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Link2 className="h-3.5 w-3.5" />
            URL Web
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="orv-btn-ghost text-xs"
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-orv-cyan" />
                Compression & envoi...
              </>
            ) : (
              <>
                <Upload className="h-4 w-4 text-orv-cyan" />
                Choisir une image (JPG, PNG, WebP)
              </>
            )}
          </button>
          <span className="text-[11px] text-slate-400">Max 5 Mo · Redimensionnée auto</span>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            type="url"
            value={urlDraft}
            onChange={(e) => setUrlDraft(e.target.value)}
            placeholder="https://exemple.com/portrait.webp"
            className="orv-input text-xs"
          />
          <button type="button" onClick={applyUrl} className="orv-btn-primary shrink-0 text-xs">
            Appliquer
          </button>
        </div>
      )}

      {error && (
        <p className="rounded border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
          {error}
        </p>
      )}

      {value ? (
        <div className="flex items-center gap-3 rounded-md border border-sky-400/20 bg-slate-950/60 p-2">
          <img
            src={resolveAssetUrl(value)}
            alt="Aperçu"
            referrerPolicy="no-referrer"
            className="h-16 w-16 rounded border border-sky-400/30 object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate font-mono text-[11px] text-slate-300">
              {value.startsWith('data:') ? 'Image locale compressée (aperçu)' : value}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-400">Prévisualisation prête</p>
          </div>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setUrlDraft('');
            }}
            className="rounded border border-rose-500/30 p-1.5 text-rose-300 transition hover:bg-rose-500/15"
            title="Retirer l'image"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <ImageIcon className="h-4 w-4" />
          <span>Aucune image personnalisée définie.</span>
        </div>
      )}
    </div>
  );
}
