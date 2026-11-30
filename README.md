# Home Server Task Manager

A lightweight personal task & alarm manager designed to run 24/7 inside Docker on your Dell OptiPlex 7070 (Ubuntu) and connect to an Android mobile app over your home Wi-Fi.

## Features

- **3 Categories**: `Daily`, `Weekly`, and `Monthly` recurring tasks
- **Optional Alarm Reminders**: Local Android alarm-clock notifications (`expo-notifications`)
- **Manual Pause / Resume**: Pause any task indefinitely without deleting it — paused tasks automatically sink to the bottom of the list
- **Persistent SQLite Storage**: Single-file SQLite database inside a Docker volume (survives container & PC restarts)
- **In-App Server IP Switcher**: Tap the gear icon (`⚙️`) in the top-right to point the app to your Mac (during testing), your OptiPlex local IP, or Tailscale later

---

## Project Structure

```text
taskManager/
├── backend/                 # Node.js + Express + SQLite API
│   ├── src/
│   │   ├── index.js
│   │   ├── db/database.js
│   │   ├── models/task.js
│   │   └── routes/tasks.js
│   ├── tests/tasks.test.js
│   └── Dockerfile
├── mobile/                  # React Native + TypeScript (Expo)
│   ├── src/
│   │   ├── app/             # Home & Add/Edit Task screens
│   │   ├── components/      # TaskCard, ToggleSwitch, ServerSettingsModal
│   │   ├── services/        # API client & notification scheduler
│   │   ├── config.ts        # Default server URL
│   │   └── types/task.ts
│   ├── app.json
│   └── eas.json
└── docker-compose.yml       # Runs the API + SQLite volume
```

---

## Step 1: Test Locally on Your Mac + Expo Go

Make sure your Mac and Android phone are on the **same Wi-Fi network**.

1. **Start the backend on your Mac** (Terminal 1):
   ```bash
   cd backend
   npm start
   ```
   Verify it works by visiting `http://localhost:3000/health` in your browser.

2. **Start the Expo dev server** (Terminal 2):
   ```bash
   cd mobile
   npm start
   ```
   Open **Expo Go** on your Android phone and scan the QR code shown in the terminal.

3. **Check the Server URL in the app**:
   - The default URL in `mobile/src/config.ts` is set to your Mac's local IP (`http://192.168.29.192:3000`).
   - If your Mac's IP changes, check it with `ipconfig getifaddr en0` and update it via the gear icon (`⚙️`) inside the app.

---

## Step 2: Test the Docker Container Locally on Mac

You already have Docker Desktop installed on your Mac. To verify the container build locally:

```bash
docker compose up -d --build
curl http://localhost:3000/health
```

To stop it when done testing on Mac:
```bash
docker compose down
```

---

## Step 3: Push Code to GitHub

1. Open **GitHub Desktop**.
2. Choose **File → Add Local Repository...** and select this `taskManager` folder (or initialize Git if prompted: `git init`).
3. Create a commit with your changes and click **Publish repository** to push it to your GitHub account.

---

## Step 4: Set Up Your Dell OptiPlex 7070 (Ubuntu Server)

SSH into your OptiPlex from your Mac terminal:

```bash
ssh <your-ubuntu-username>@<optiplex-ip>
```

### 4a. Install Git and Docker Engine (via official `apt` repository)

Run these commands on your **Ubuntu OptiPlex**:

```bash
# 1. Update apt and install prerequisites + Git
sudo apt-get update
sudo apt-get install -y ca-certificates curl git

# 2. Add Docker's official GPG key
sudo install -m 0755 -d /etc/apt/keyrings
sudo curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
sudo chmod a+r /etc/apt/keyrings/docker.asc

# 3. Add Docker's official apt repository
echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" | \
  sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

# 4. Install Docker Engine and Docker Compose plugin
sudo apt-get update
sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin

# 5. Allow your user to run docker without sudo (log out and back in after this)
sudo usermod -aG docker $USER
newgrp docker

# 6. Verify Docker works
docker --version
docker compose version
```

### 4b. Allow Port 3000 (if UFW firewall is enabled)

```bash
sudo ufw status
# If status is active, allow SSH and port 3000:
sudo ufw allow OpenSSH
sudo ufw allow 3000/tcp
```

### 4c. Clone and Run the App 24/7 on OptiPlex

```bash
git clone https://github.com/<your-username>/taskManager.git
cd taskManager
docker compose up -d --build
```

Check that it is running and healthy:

```bash
docker compose ps
curl http://localhost:3000/health
hostname -I   # Note your OptiPlex local IP (e.g. 192.168.1.50)
```

> **Tip:** Reserve a static local IP for the OptiPlex in your Wi-Fi router's DHCP settings so its IP never changes after a reboot.

Because `docker-compose.yml` has `restart: unless-stopped`, the container will automatically start whenever the OptiPlex powers on or reboots.

### 4d. Monitoring Your OptiPlex Performance (24/7 Burn-In Test)

- Container CPU/memory usage: `docker stats`
- Server logs: `docker compose logs -f`
- System uptime & load: `uptime`

---

## Step 5: Build the Standalone Android APK & Sideload via USB

Before building the final APK, update `DEFAULT_SERVER_URL` in `mobile/src/config.ts` to your OptiPlex's static local IP (e.g. `http://192.168.1.50:3000`) — or keep it editable via the in-app gear icon (`⚙️`).

1. **Log in to Expo (free account) and build the APK** (from `mobile/` on your Mac):
   ```bash
   cd mobile
   npx eas login
   npm run build:apk
   ```
   EAS will compile the `.apk` in the cloud and print a download link when finished. Download the `.apk` file to your Mac.

2. **Install the APK onto your Android phone over USB (`adb`)**:
   - On your Android phone: enable **Developer Options** (tap *Build number* 7 times in Settings → About phone) and turn on **USB Debugging**.
   - Connect your phone to your Mac via USB and accept the debugging prompt on your phone.
   - Run on your Mac:
     ```bash
     adb devices
     adb install path/to/your-app.apk
     ```

---

## Optional: Pushing a Pre-Built Image to Docker Hub

If you prefer building the image on your Mac and pulling it on the OptiPlex instead of building on the OptiPlex:

```bash
# On Mac (build multi-arch for Intel/AMD OptiPlex + Apple Silicon)
docker buildx build --platform linux/amd64 -t <your-dockerhub-user>/task-manager-api:latest --push ./backend
```

Then on the OptiPlex, replace `build:` in `docker-compose.yml` with `image: <your-dockerhub-user>/task-manager-api:latest` and run `docker compose up -d`.

---

## Optional Later: Remote Access with Tailscale

When you want to access your OptiPlex and tasks outside your home Wi-Fi:

1. Install Tailscale on Ubuntu:
   ```bash
   curl -fsSL https://tailscale.com/install.sh | sh
   sudo tailscale up
   tailscale ip -4   # Gives your OptiPlex a private 100.x.y.z IP
   ```
2. Install the **Tailscale** app from Google Play on your Android phone and sign in with the same account.
3. Open the Task Manager app → tap `⚙️` → enter `http://<tailscale-ip>:3000` and save.
