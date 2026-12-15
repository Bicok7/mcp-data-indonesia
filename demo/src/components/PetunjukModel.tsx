import type { InfoServer, Penyedia } from '../types';
import { Icon } from './Icon';

/** Yang harus dilakukan kalau model yang dipilih belum bisa dipakai. */
export function PetunjukModel({ info, penyedia }: { info: InfoServer; penyedia: Penyedia }) {
  return (
    <div className="alert alert-warn" role="status">
      <Icon name="warning" />
      <div>
        {penyedia === 'ollama' ? (
          <>
            <strong>Model {info.model.ollama.nama} belum ada di Ollama</strong>
            Jalankan <code>ollama pull {info.model.ollama.nama}</code>, lalu muat ulang halaman ini.
          </>
        ) : (
          <>
            <strong>Claude API belum terhubung</strong>
            Jalankan <code>ant auth login</code> atau isi <code>ANTHROPIC_API_KEY</code>, lalu jalankan ulang
            demo. Pemakaiannya berbayar per token.
          </>
        )}
      </div>
    </div>
  );
}
