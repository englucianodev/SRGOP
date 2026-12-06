# SRGOP completo numa VPS (teste de 1 semana)

Tudo roda numa única máquina, com `docker compose`, num ambiente **separado** do sistema
publicado (srgop.vercel.app, Render e Atlas continuam como estão):

| Serviço | O que faz |
|---|---|
| `caddy` | HTTPS automático (Let's Encrypt), entrega o frontend e repassa `/api` e `/socket.io` à API |
| `api` | Backend Node (Express + Socket.IO) |
| `mongo` | MongoDB 8 em *replica set* de um nó (o backend usa transações); sem porta aberta para fora |
| `backup` | `mongodump` diário em `deploy/backups` (mantém 10 dias) |
| `simulador` | Policiais e CPU fictícios; só sobe quando chamado (`--profile simulacao`) |

Todos reiniciam sozinhos se o processo cair ou a VPS reiniciar. O estado do simulador em
`simulacao/dados` permite continuar de onde parou.

## 0. O que contratar

- **VPS:** 4 vCPU e 16 GB de RAM (ex.: Hostinger KVM 4), Ubuntu 24.04, datacenter no Brasil.
  Com 2 vCPU e 8 GB funciona, mas use `MONGO_CACHE_GB=1`, `SIM_MEM_LIMIT=4g` e
  `SIM_ATORES_NAVEGADOR=1` ou `2`.
- **Domínio:** o GPS do navegador, o cookie seguro e o service worker exigem HTTPS, e o HTTPS
  exige um nome. Serve um gratuito (DuckDNS: crie `algo.duckdns.org` e aponte para o IP da VPS)
  ou um domínio próprio com um registro `A` para o IP.
- Reserve 8 a 9 dias: pausas e indisponibilidade não contam no tempo testado.

## 1. Preparar a VPS (uma vez)

Entre por SSH como root e crie um usuário para o trabalho:

```bash
adduser srgop && usermod -aG sudo srgop
rsync --archive --chown=srgop:srgop ~/.ssh /home/srgop   # se entrou com chave SSH
```

Entre de novo como `srgop` e rode:

```bash
sudo apt update && sudo apt upgrade -y
sudo timedatectl set-timezone America/Fortaleza
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443 && sudo ufw --force enable
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER      # saia e entre de novo no SSH
```

Confira que o domínio já responde com o IP da VPS: `getent hosts SEU_DOMINIO`.

## 2. Código e configuração

```bash
git clone https://github.com/englucianodev/SRGOP.git ~/srgop
cd ~/srgop/deploy
cp .env.example .env && cp simulacao.env.example simulacao.env
chmod 600 .env simulacao.env
openssl rand -hex 32   # rode 2 vezes: uma para JWT_SECRET, outra para SIMULATION_BYPASS_TOKEN
nano .env              # DOMAIN, JWT_SECRET, SIMULATION_BYPASS_TOKEN, SEED_PASSWORD, VITE_CARTO_API_KEY
nano simulacao.env     # SIM_PASSWORD e SIM_ADMIN_PASSWORD (= SEED_PASSWORD do .env)
```

O código precisa estar no GitHub com as alterações do simulador. Sem `git`, copie as pastas
`backend`, `frontend`, `simulacao` e `deploy` com `scp`, **sem** `simulacao/dados` (estado de
outra simulação) e sem arquivos `.env`.

## 3. Subir o sistema

```bash
sh build-frontend.sh                       # compila o frontend para https://SEU_DOMINIO
docker compose up -d --build               # mongo, api, caddy e backup
docker compose ps                          # todos "running"/"healthy"
docker compose run --rm api npm run seed   # cidades, admin@srgop.local e dados de demonstração
```

Abra `https://SEU_DOMINIO` e entre com `admin@srgop.local` e a `SEED_PASSWORD`.

**Mesmas 15 cidades da simulação anterior:** o seed cria 14. Na tela de cidades do
Administrativo, cadastre **Capinzal do Norte** e **Governador Archer** (com as mesmas coordenadas
do sistema publicado) e desative **Fortuna**. O simulador usa todas as cidades ativas.

## 4. Simulação

```bash
docker compose --profile simulacao build simulador
docker compose --profile simulacao run --rm simulador npm run seed        # 135 praças (3 por equipe) + 3 oficiais
docker compose --profile simulacao run --rm simulador npm run verificar
docker compose --profile simulacao up -d simulador
docker compose logs -f --tail 50 simulador                                # Ctrl+C só sai da visualização
```

## 5. Acompanhar (uma vez por dia)

```bash
docker compose exec simulador npm run status    # horas testadas e problemas do dia
docker stats --no-stream                        # memória e CPU de cada serviço
ls -lh backups/                                 # backup do dia
df -h /                                         # espaço em disco
```

Controle: `npm run pausar`, `npm run retomar` e `npm run encerrar` (com
`docker compose exec simulador` antes). Painel no seu computador: veja `simulacao/README.md`.

## 6. Fim da semana

```bash
docker compose exec simulador npm run relatorio
docker compose stop simulador
docker compose exec backup sh -c 'mongodump --uri="mongodb://mongo:27017/srgop?replicaSet=rs0" --gzip --archive=/backups/srgop-final.gz'
tar -czf ~/resultado-srgop.tgz -C ~/srgop simulacao/dados deploy/backups/srgop-final.gz
```

No seu computador (PowerShell):

```powershell
scp srgop@IP_DA_VPS:~/resultado-srgop.tgz .
```

O arquivo traz o relatório final, os eventos e métricas da semana e uma cópia do banco. Depois de
conferir que ele abre, cancele a VPS. Não há o que limpar no sistema publicado.

## Problemas comuns

| Sintoma | Causa provável |
|---|---|
| Caddy não emite o certificado | DNS ainda não aponta para a VPS, ou portas 80/443 fechadas |
| Login recusado com "Origem não autorizada" | `DOMAIN` do `.env` diferente do endereço aberto no navegador |
| Mapa sem fundo | `VITE_CARTO_API_KEY` vazio no `build-frontend.sh` |
| `verificar` acusa limite de requisições | `SIMULATION_BYPASS_TOKEN` vazio ou diferente entre API e simulador |
| Mudou o código | `git pull`, `sh build-frontend.sh` e `docker compose up -d --build` |
