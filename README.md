# Home Server Task Manager

A lightweight personal task & alarm manager designed to run 24/7 inside Docker on your Dell OptiPlex 7070 (Ubuntu) and connect to an Android mobile app over your home Wi-Fi.

## Features

- **3 Categories**: `Daily`, `Weekly`, and `Monthly` recurring tasks
- **Loud Ringing Alarm Reminders**: Native Android `AlarmManager.setAlarmClock` + looping alarm ringtone (`mobile/modules/task-alarm`) with a full-screen Dismiss screen and boot persistence
- **Manual Pause / Resume**: Pause any task indefinitely without deleting it — paused tasks automatically sink to the bottom of the list
- **Persistent SQLite Storage**: Single-file SQLite database inside a Docker volume (survives container & PC restarts)
- **In-App Server IP Switcher**: Tap the gear icon (`⚙️`) in the top-right to update/test the OptiPlex IP or Tailscale IP anytime without rebuilding the APK, plus an Alarm Diagnostics & 5-second test alarm button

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
├── mobile/                  # React Native + TypeScript (Expo) + Kotlin Alarm Module
│   ├── modules/task-alarm/  # Native Android AlarmManager + Ringtone service
│   ├── src/
│   │   ├── app/             # Home & Add/Edit Task screens
│   │   ├── components/      # TaskCard, ToggleSwitch, ServerSettingsModal
│   │   ├── services/        # API client & alarm scheduler
│   │   ├── config.ts        # Default server URL (http://192.168.29.53:3000)
│   │   └── types/task.ts
│   ├── assets/images/       # Custom sage-green "tm" app icon & splash screen
│   ├── app.json
│   └── eas.json
└── docker-compose.yml       # Runs the API + SQLite volume
```

---

## Step 1: Optional UI Preview During Development

Make sure your Mac and Android phone are on the **same Wi-Fi network**.

> **Note:** **Expo Go** is only for quick UI previews during development — it does **not** include the custom native Kotlin alarm module (`mobile/modules/task-alarm`). To test real ringing alarms, build the standalone APK (Step 5).

1. **Start the backend on your Mac** (Terminal 1):
   ```bash
   cd backend
   npm start
   ```
   Verify it works by visiting `http://localhost:3000/health` in your browser.

2. **Start the Metro dev server** (Terminal 2):
   ```bash
   cd mobile
   npm start
   ```
   Scan the QR code in Expo Go (for UI preview) or press `a` if running a debug build.

3. **Check the Server URL in the app**:
   - The default URL in `mobile/src/config.ts` is set to your Dell OptiPlex (`http://192.168.29.53:3000`).
   - You can change or test it anytime via the gear icon (`⚙️`) inside the app.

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

Before building the APK, verify `DEFAULT_SERVER_URL` in `mobile/src/config.ts` matches your OptiPlex's static local IP (currently `http://192.168.29.53:3000`) — or update it anytime via the in-app gear icon (`⚙️`).

### Option A: Local Build with Android Studio / Gradle (Recommended — fast on Apple Silicon)

1. **Generate `mobile/android/` and compile the release APK** (from `mobile/` on your Mac):
   ```bash
   cd mobile
   npx expo prebuild --platform android --no-install
   cd android
   ANDROID_HOME="$HOME/Library/Android/sdk" ./gradlew assembleRelease
   ```
   The finished APK is output at:
   `mobile/android/app/build/outputs/apk/release/app-release.apk`

2. **Install onto your Android phone over USB (`adb`)**:
   - Enable **Developer Options → USB Debugging** on your Android phone and connect via USB.
   - Run:
     ```bash
     adb devices
     adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
     ```

### Option B: Cloud Build via EAS (No Android Studio required)

```bash
cd mobile
npx eas login
npm run build:apk
```
EAS compiles the `.apk` on Expo's cloud servers and prints a download URL. Download it and run `adb install -r <downloaded-file>.apk`.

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
