<div align="center">
    <img src="./assets/logo.png" width="420" alt="ARR SAC Tool" />
    <br><br>
    <a href="https://github.com/ymcui/ARR-SAC-Tool/releases/latest"><img src="https://img.shields.io/github/v/release/ymcui/ARR-SAC-Tool?label=version" alt="Release Version" /></a>
    <a href="./LICENSE"><img src="https://img.shields.io/github/license/ymcui/ARR-SAC-Tool" alt="License" /></a>
    <a href="#requirements"><img src="https://img.shields.io/badge/Python-3.9%2B-3776AB?logo=python&amp;logoColor=white" alt="Python 3.9+" /></a>
    <a href="https://github.com/ymcui/ARR-SAC-Tool/commits/main/"><img src="https://img.shields.io/github/last-commit/ymcui/ARR-SAC-Tool" alt="Last Commit" /></a>
    <a href="https://colab.research.google.com/github/ymcui/ARR-SAC-Tool/blob/v4.1.0/notebooks/arr_sac_tool.ipynb"><img src="https://colab.research.google.com/assets/colab-badge.svg" alt="Open in Colab" /></a>
    <br><br>
</div>

A dashboard for Senior Area Chairs (SACs) during ACL Rolling Review (ARR) and the commitment stage of supported conferences. By default, it runs on your own computer.

> [!NOTE]
> **New in v4.1** — Copy an upgrade command from **Update available** or open the matching notebook in Colab. The wheel includes the web interface. No Node.js, npm, or Git required.

💻 What You Can Monitor:
- Per-paper status, scores, comments, and analytics
- ARR-stage area chair (AC) status and meta-review progress
- Delay notifications and emergency declarations in **Alerts**
- Confidential comments and issue reports about reviews and meta-reviews in **Comments**
- Commitment-stage ranking fields, including XLSX export for offline SAC ranking

<p align="center">
    <img src="./assets/banner.jpg" alt="Dashboard preview showing paper and review status" />
</p>

## Requirements

- An OpenReview account with the appropriate role and paper assignments for your venue. Sign-in requiring MFA is not supported.
- [Python](https://www.python.org/downloads/) 3.9 or newer with pip (**Python 3.12 recommended**).

<details>
<summary>Troubleshooting</summary>

- On Python 3.13 or newer, `editdistance` may require a C++ compiler.
- If `arr-sac-tool` is not found, try `python -m arr_sac_tool`.
- If port 8000 is busy, use `arr-sac-tool --port 8080`.

</details>

## Quick start

### Install or upgrade

Stop the dashboard with `Ctrl+C` before upgrading. Use the same Python environment you used to install it.

Once the [official PyPI package](https://pypi.org/project/arr-sac-tool/) is published by
[`ymcui/ARR-SAC-Tool`](https://github.com/ymcui/ARR-SAC-Tool/releases/latest), use the same command for installation and upgrades:

```bash
python -m pip install -U arr-sac-tool
```

If the release is not yet on PyPI, use the wheel link in the [latest GitHub release](https://github.com/ymcui/ARR-SAC-Tool/releases/latest).
You can also install a downloaded wheel from its directory, for example:

```bash
python -m pip install -U ./arr_sac_tool-4.1.0-py3-none-any.whl
```

### Run

```bash
arr-sac-tool
```

Keep the terminal open and sign in with your OpenReview email and password. If your browser doesn't open automatically, go to [http://127.0.0.1:8000](http://127.0.0.1:8000).

To stop the dashboard, press `Ctrl+C` in the terminal.

## Update the Dashboard

When a new version is released, you’ll see an **Update available** notice at the top of the dashboard. Click it to copy the upgrade command or view the release notes. If the version is not yet on PyPI, choose **Use GitHub instead** to copy a command for that release. Stop the dashboard, run the command in the same Python environment, then start `arr-sac-tool` again.

## Latest Supported Venues

The following venues are actually verified and used. The tool may also work for other venues. Give it a try.

**ARR Stage:**
- aclweb.org/ACL/ARR/2026/January, aclweb.org/ACL/ARR/2026/March, aclweb.org/ACL/ARR/2026/May, aclweb.org/ACL/ARR/2026/August

**Commitment Stage:**
- aclweb.org/ACL/2026/Conference
- EMNLP/2026/Conference

## Usage for ARR Stage

After you sign in, the dashboard checks your OpenReview groups for eligible venues. A single match opens automatically. If you see several venues, select your review cycle under **ARR Stage**.

If your venue is missing or the lookup fails, select **Enter venue ID manually**, enter the ID, and click **Load venue**. To switch venues later, click your name in the top right.

<details> <summary>How to find Venue ID?</summary>

The venue ID is the part of the OpenReview URL after `https://openreview.net/group?id=`. For example, for the ARR March 2026 venue, the URL is: `https://openreview.net/group?id=aclweb.org/ACL/ARR/2026/March`, so the venue ID is `aclweb.org/ACL/ARR/2026/March`.

</details>

<p align="center">
    <br>
    <img src="./assets/venue-picker.png" width="600" alt="Venue picker with ARR review cycles and commitment conferences" />
    <br>
</p>

### Page: Papers

**Papers** lists the papers assigned to you for the selected ARR cycle. Click a paper to see its details.

The summary shows how many papers have at least three reviews (**Ready for rebuttal**) and how many more reviews are needed to reach that threshold (**Missing reviews**). Both counts reflect the current search.

<p align="center">
    <br>
    <img src="./assets/arr-paper-details.png" width="800" alt="ARR paper with reviewer scores and an expanded meta-review" />
    <br>
</p>

### Page: Area Chairs

Use **Area Chairs** to track review and meta-review progress for each AC.

<p align="center">
    <br>
    <img src="./assets/area-chairs.png" width="800" alt="Review and meta-review progress by area chair" />
    <br>
</p>

Click an AC to see their assigned papers and the status of each one. Use **Copy email** to copy their email address when available.

<p align="center">
    <br>
    <img src="./assets/area-chair-assignments.png" width="800" alt="Papers assigned to one area chair and their review status" />
    <br>
</p>

### Page: Alerts

**Alerts** shows delay notifications and emergency declarations alongside each paper's review count. Click a paper to read the alert and any replies.

<p align="center">
    <br>
    <img src="./assets/review-alerts.png" width="800" alt="Review alerts with a delay notification and the area chair’s reply" />
    <br>
</p>

### Page: Comments

**Comments** includes confidential author–editor comments and issue reports about reviews and meta-reviews. Click a paper to expand the discussion. Select **View on OpenReview** to open a specific post in its original thread.

<p align="center">
    <br>
    <img src="./assets/paper-comments.png" width="800" alt="Confidential discussion between authors and an area chair" />
    <br>
</p>

### Page: Analytics

In `Analytics`, you can view various metrics and visualizations related to the papers and reviews in the ARR stage.

<p align="center">
    <br>
    <img src="./assets/arr-analytics.png" width="800" alt="ARR paper types, review counts and score distributions" />
    <br>
</p>

## Usage for Commitment Stage

Choose a conference under **Commitment Stage**, then open **Papers** to see your assignments. Some conferences list ARR SACs as ACs in OpenReview, so the venue card may show **AC**.

To rank papers offline, click **Export XLSX** on the **Papers** page. The workbook includes review scores, available meta-reviews, and blank fields for your rankings and recommendations. All loaded active papers appear in paper-number order, regardless of your search or sort settings.

<p align="center">
    <br>
    <img src="./assets/commitment-papers.png" width="800" alt="Commitment-stage papers and the Export XLSX button" />
    <br>
</p>

> [!CAUTION]
> Excel edits stay in the workbook. Check the full reviews and submit your recommendations in OpenReview.

## Running In Colab (not recommended)

For temporary access, use the [ARR SAC Tool in Colab notebook](https://colab.research.google.com/github/ymcui/ARR-SAC-Tool/blob/v4.1.0/notebooks/arr_sac_tool.ipynb).

To update in Colab, sign out and run **Stop**. Open the notebook linked from **Update available** and run **Install** and **Start** there.

## Privacy

- The dashboard backend sends your email and password to OpenReview to sign you in. The app does not save your password to disk.
- With Colab, your credentials and review data pass through Google's infrastructure. Only use it if your venue and institution allow this.
- The backend caches dashboard data in memory. Your browser remembers recent venue IDs separately for each OpenReview profile.
- Update checks contact GitHub without sending OpenReview credentials or review data.

## Feedback

As ARR and *ACL conferences are making updates to processes and tools, the provided tools may not fully adapt to any ARR cycle or commitment stage. If you encounter any issues or have suggestions for improvement, please feel free to open an issue in this repository. Please omit personal and confidential information.
