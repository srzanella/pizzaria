#!/bin/sh
# Cópia de segurança do banco (roda no serviço "backup" do docker-compose de produção).
# Todo dia às BACKUP_HORA (padrão 4h, horário de Brasília) grava /backups/<banco>-AAAA-MM-DD_HHMM.dump (um por banco)
# (pasta backups/ no servidor) e apaga as com mais de BACKUP_DIAS dias (padrão 14).
# Na primeira subida, ou se a última cópia tiver mais de um dia, já faz uma na hora.
# Cada cópia é conferida (pg_restore --list) antes de valer. Restaurar: veja SERVIDOR.md.
DIAS=${BACKUP_DIAS:-14}
HORA=${BACKUP_HORA:-4}
export TZ='<-03>3'   # Brasília (sem horário de verão desde 2019)

# SaaS: um arquivo por banco. pizzaria-* é o da empresa nº 1 (nome de sempre), saas-* o de controle (empresas,
# planos, faturas) e emp_<empresa>-* o de cada empresa criada pelo portal.
copia() {
  quando=$(date +%Y-%m-%d_%H%M)
  for banco in $(psql -d "$PGDATABASE" -Atc "SELECT datname FROM pg_database WHERE NOT datistemplate AND datname <> 'postgres' ORDER BY datname"); do
    arq="/backups/$banco-$quando.dump"
    if pg_dump -Fc -d "$banco" -f "$arq.parcial" && pg_restore --list "$arq.parcial" > /dev/null; then
      mv "$arq.parcial" "$arq"
      echo "$(date '+%d/%m %H:%M') cópia ok: $(basename "$arq") ($(du -h "$arq" | cut -f1))"
    else
      rm -f "$arq.parcial"
      echo "$(date '+%d/%m %H:%M') A CÓPIA DE $banco FALHOU (veja as mensagens acima)" >&2
    fi
  done
  find /backups -name '*.dump' -mtime +"$DIAS" -delete
}

mkdir -p /backups
[ -n "$(find /backups -name 'pizzaria-*.dump' -mtime -1 2>/dev/null | head -1)" ] || copia
while :; do
  agora=$(date +%s)
  seg=$(( (agora - 3 * 3600) % 86400 ))            # segundos desde a meia-noite em Brasília
  falta=$(( (HORA * 3600 - seg + 86400) % 86400 ))
  [ "$falta" -lt 60 ] && falta=$(( falta + 86400 ))
  sleep "$falta"
  copia
done
