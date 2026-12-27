#!/bin/sh
# Backup diário do banco e dos arquivos. Escreve em .parcial e só renomeia se terminou bem.
umask 077
while :; do
  d=/backups/$(date +%Y-%m-%d_%H%M)
  if pg_dump -Fc -f "$d.dump.parcial" && mv "$d.dump.parcial" "$d.dump" \
    && tar -czf "$d.arquivos.tgz.parcial" -C /arquivos . && mv "$d.arquivos.tgz.parcial" "$d.arquivos.tgz"; then
    echo "backup ok: $d"
    # só apaga os antigos quando o novo deu certo
    find /backups -maxdepth 1 \( -name '*.dump' -o -name '*.arquivos.tgz' \) -mtime +14 -delete
    sleep 86400
  else
    echo "BACKUP FALHOU: $d" >&2
    rm -f /backups/*.parcial
    sleep 600
  fi
done
