# Deploy to one EC2 server

Runs the whole system on a single `t3.small` with Docker Compose. Only port 80 is public.

## Before you start

- The six images are published by the CD workflow to GitHub Container Registry. Set each
  package to **Public** once, so the server can pull them without a token.
- EC2: Amazon Linux 2023, `t3.small`, 30 GB gp3, a public subnet, and an IAM role with
  `AmazonSSMManagedInstanceCore`.
- Security group inbound: port 80 only. Connect with SSM Session Manager, not SSH.

## Install (once)

```bash
sudo dnf install -y docker git
sudo systemctl enable --now docker
sudo mkdir -p /usr/local/lib/docker/cli-plugins
sudo curl -fsSL https://github.com/docker/compose/releases/download/v5.0.2/docker-compose-linux-x86_64 -o /usr/local/lib/docker/cli-plugins/docker-compose
sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose

# 2 GB of swap, as a safety margin on a 2 GB server
sudo dd if=/dev/zero of=/swapfile bs=1M count=2048
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## Configure (once)

```bash
cd ~
git clone https://github.com/TehillaZ/smart-expense-orchestrator.git
cd smart-expense-orchestrator
cp infra/dapr/components/secrets.example.json infra/dapr/components/secrets.json
echo "POSTGRES_PASSWORD=$(openssl rand -hex 16)" >> infra/.env
echo "JWT_SIGNING_KEY=$(openssl rand -hex 32)" >> infra/.env
```

The AI provider defaults to `Stub`, which needs no API key.

## Start

```bash
sudo docker compose -f infra/docker-compose.yml -f infra/docker-compose.aws.yml up -d
```

Open `http://<public-ip>`. Run the same command again after stopping and starting the
server, so every Dapr sidecar rejoins its service.

## Update to the latest images

```bash
git pull
sudo docker compose -f infra/docker-compose.yml -f infra/docker-compose.aws.yml pull
sudo docker compose -f infra/docker-compose.yml -f infra/docker-compose.aws.yml up -d
```

## Use RDS instead of the container

Set `APPROVAL_STATE_CONNECTION_STRING` in `infra/.env` (see `.env.example`) and run the
start command again. The RDS security group must allow port 5432 from the server's group.
