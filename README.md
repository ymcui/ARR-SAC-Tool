# ARR SAC Tool

A dashboard for Senior Area Chairs (SACs) during ACL Rolling Review (ARR) and the commitment stage of supported conferences. By default, it runs on your own computer.

💻 What You Can Monitor:
- Per-paper status, scores, comments, and analytics
- ARR-stage area chair (AC) status, meta-review management
- Delay notifications and emergency declarations in **Alerts**
- Confidential comments and issue reports about reviews and meta-reviews in **Comments**
- Commitment-stage ranking fields, including XLSX export for offline SAC ranking

![banner](./assets/banner.jpg)

> [!NOTE]
> - Use the latest code when available (an icon will show if there are updates) to get the latest features and bug fixes.
> - For detailed changelog, please check [CHANGELOG.md](./CHANGELOG.md).

## Latest Supported Venues

#### ARR Stage

- aclweb.org/ACL/ARR/2026/January
- aclweb.org/ACL/ARR/2026/March
- aclweb.org/ACL/ARR/2026/May
- **aclweb.org/ACL/ARR/2026/August**

#### Commitment Stage

- aclweb.org/ACL/2026/Conference
- **EMNLP/2026/Conference**

> [!NOTE]
> The tool may also work for other venues not listed above. Give it a try.

## Requirements

- An OpenReview account with the appropriate role for your venue
- [Node.js](https://nodejs.org/) 20.19.0 or newer, which includes `npm`
- [Python](https://www.python.org/downloads/) 3.9 or newer
- [Git](https://git-scm.com/downloads) to download and update the dashboard

## Installation

Already installed? [Start the dashboard](#start-the-dashboard). If you previously skipped the build step, follow the [update instructions](#update-the-dashboard) once.

For your first installation, open a terminal and run these commands to download and build the dashboard.

```bash
git clone https://github.com/ymcui/ARR-SAC-Tool.git
cd ARR-SAC-Tool
npm install
npm run build
```

## Start the Dashboard

Each time you want to use the dashboard, run this command in the `ARR-SAC-Tool` folder.

```bash
npm start
```

1. The first launch may take a few minutes while the dashboard creates a local Python environment (`.venv`) and installs the required packages automatically.

2. Keep the terminal open. Once the dashboard is ready, open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser and sign in with your OpenReview email and password.

3. To stop the dashboard, press `Ctrl+C` in the terminal.

## Update the Dashboard

I recommend using the latest version to get new features and fixes. Stop the dashboard if it is running. Then run these commands in the `ARR-SAC-Tool` folder to download, build, and start the latest version.

```bash
git pull
npm install
npm run build
npm start
```

## Usage for ARR Stage

After you sign in, the dashboard checks your OpenReview groups for eligible venues. A single match opens automatically. If you see several venues, select your review cycle under **ARR Stage**.

If your venue is missing or the lookup fails, select **Enter venue ID manually**, enter the ID, and click **Load venue**. To switch venues later, click your name in the top right.

<details> <summary>How to find Venue ID?</summary>

The venue ID is the part of the OpenReview URL after `https://openreview.net/group?id=`. For example, for the ARR March 2026 venue, the URL is: `https://openreview.net/group?id=aclweb.org/ACL/ARR/2026/March`, so the venue ID is `aclweb.org/ACL/ARR/2026/March`.

</details>

<p align="center">
    <br>
    <img src="./assets/2-venue.png" width="600"/>
    <br>
</p>

### Page: Papers

**Papers** lists the papers assigned to you for the selected ARR cycle. Click a paper to see its details.

The summary shows how many papers have at least three reviews (**Ready for rebuttal**) and how many more reviews are needed to reach that threshold (**Missing reviews**). Both counts reflect the current search.

<p align="center">
    <br>
    <img src="./assets/3-paper-view.png" width="800"/>
    <br>
</p>

### Page: Area Chairs

Use **Area Chairs** to track review and meta-review progress for each AC.

<p align="center">
    <br>
    <img src="./assets/4-ac-dashboard.png" width="800"/>
    <br>
</p>

Click an AC to see their assigned papers and the status of each one. Use **Copy email** to copy their email address when available.

<p align="center">
    <br>
    <img src="./assets/4-ac-dashboard-detail.png" width="800"/>
    <br>
</p>

### Page: Alerts

**Alerts** shows delay notifications and emergency declarations alongside each paper's review count. Click a paper to read the alert and any replies.

<p align="center">
    <br>
    <img src="./assets/8-alerts.png" width="800"/>
    <br>
</p>

### Page: Comments

**Comments** includes confidential author–editor comments and issue reports about reviews and meta-reviews. Click a paper to expand the discussion. Select **View on OpenReview** to open a specific post in its original thread.

<p align="center">
    <br>
    <img src="./assets/5-comments.png" width="800"/>
    <br>
</p>

### Page: Analytics

In `Analytics`, you can view various metrics and visualizations related to the papers and reviews in the ARR stage.

<p align="center">
    <br>
    <img src="./assets/6-analytics.png" width="800"/>
    <br>
</p>

## Usage for Commitment Stage

Choose a conference under **Commitment Stage**, then open **Papers** to see your assignments. Some conferences list ARR SACs as ACs in OpenReview, so the venue card may show **AC**.

To rank papers offline, click **Export XLSX** on the **Papers** page. The workbook includes review scores, available meta-reviews, and blank fields for your rankings and recommendations.

<p align="center">
    <br>
    <img src="./assets/7-commitment.png" width="800"/>
    <br>
</p>

> [!CAUTION]
>  Please do not solely rely on the exported Excel file for ranking, as it may not contain all the information you need (like detailed reviews, etc.). Always check the original OpenReview page for each paper to get the full context before making your final decision.

## Running In Colab (not recommended)

For everyday use, we recommend running the dashboard locally. For temporary access, use the [ARR SAC Tool in Colab notebook](https://colab.research.google.com/drive/1b-jFIEwWNPZVPwTS_FL8iQoVe4ijj6TL?usp=sharing) or follow the steps below in a fresh Colab runtime that meets the [Node.js requirement](#requirements). Run each block in a separate cell.

First, clone the repository and open its folder.

```python
!git clone https://github.com/ymcui/ARR-SAC-Tool.git
%cd ARR-SAC-Tool
```

Next, install the dependencies, build the dashboard, and start it in the background. Wait for `Dashboard ready` before running the next cell.

```bash
%%bash
set -e
npm install
npm run build
nohup env ARR_SAC_USE_SYSTEM_PYTHON=1 ARR_SAC_API_PYTHON=python3 \
  npm start </dev/null >/tmp/arr-sac-tool.log 2>&1 &

for i in {1..60}; do
  if curl -fs http://127.0.0.1:8000/api/health >/dev/null; then
    echo "Dashboard ready"
    exit 0
  fi
  sleep 1
done
echo "Dashboard startup timed out. Check /tmp/arr-sac-tool.log." >&2
tail -n 50 /tmp/arr-sac-tool.log >&2
exit 1
```

Finally, open a temporary Cloudflare tunnel to the web server on port `8000`. The web server forwards API requests to the backend on port `8001`.

```bash
%%bash
set -e
wget -q https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-amd64 -O cloudflared
chmod +x cloudflared
./cloudflared tunnel --url http://127.0.0.1:8000
```

Open the `trycloudflare.com` URL shown in the output. Keep the tunnel cell running while you use the dashboard.

> [!CAUTION]
> Anyone with the tunnel URL can reach the dashboard. Keep the URL private. When you finish, sign out and stop the tunnel cell to close public access. The dashboard continues running in the background until you stop it or the runtime shuts down.

## Privacy

- The dashboard backend sends your email and password to OpenReview to sign you in. The app does not save your password to disk.
- By default, the backend runs on your computer. With the Colab setup above, your login and dashboard requests pass through the Cloudflare tunnel to the backend in your Colab runtime.
- The backend caches dashboard data in memory. Your browser remembers recent venue IDs separately for each OpenReview profile.

## Feedback

As ARR and *ACL conferences are making updates to processes and tools, the provided tools may not fully adapt to any ARR cycle or commitment stage. If you encounter any issues or have suggestions for improvement, please feel free to open an issue in this repository.
