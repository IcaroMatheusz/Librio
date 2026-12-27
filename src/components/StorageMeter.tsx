import { useEffect, useState } from "react";

import { getUserStorage } from "../services/storageService";
import type { UserStorage } from "../types/database";
import { ProgressBar } from "../ui/controls";
import { formatBytes } from "../utils/formatBytes";

export function StorageMeter() {
  const [storage, setStorage] = useState<UserStorage>();
  useEffect(() => {
    let active = true;
    void getUserStorage()
      .then((value) => active && setStorage(value))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  if (!storage) return null;
  return (
    <div className="text-xs text-mute">
      <ProgressBar value={(storage.used_bytes / storage.max_bytes) * 100} label="Espaço usado na nuvem" className="mb-1.5" />
      {formatBytes(storage.used_bytes)} de {formatBytes(storage.max_bytes)} na nuvem
    </div>
  );
}
