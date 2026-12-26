# n8n-nodes-hearthis

This is an n8n community node for [hearthis.at](https://hearthis.at/), a platform for DJ mixes, music and podcasts. It uploads, edits and finds sounds, and starts workflows when a new sound comes out.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/reference/license/) workflow automation platform.

[Installation](#installation) · [Operations](#operations) · [Credentials](#credentials) · [Usage](#usage) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) for community nodes. The package is called `n8n-nodes-hearthis`.

## Operations

**hearthis.at Trigger** starts a workflow when a new public sound comes out, on your own profile or on any other. n8n checks at the interval you set. The first check after you activate the workflow sets the starting point, so with a long interval, sounds that come out before it are not reported. A sound you uploaded earlier as private counts when you publish it.

**hearthis.at**

| Resource | Operations |
| --- | --- |
| Sound | Upload, Get, Get Many (newest, popular, by profile, search), Update, Set Cover, Delete |
| Set | Create, Get Many, Get Sounds, Add Sound, Remove Sound |
| Profile | Get |
| Account | Get, Get Statistics |

## Credentials

You need a hearthis.at account with Premium and a personal API key:

1. Open [the API keys in the hearthis.at Studio](https://studio.hearthis.at/channel/#account) and create a key.
2. Give it the right to read. Add the right to write if your workflows upload or change sounds or sets.
3. In n8n, create a credential of the type **hearthis.at API** and paste the key.

You can revoke a key in the same place at any time.

## Usage

**Uploads are private unless you switch "Private" off.** A public upload is online at once and your followers are told. To publish later, leave it private and set "Release At".

**Where the audio file comes from:** any node that outputs a file works, for example Google Drive, Dropbox, HTTP Request or Read/Write Files from Disk. Enter the name of its output field in "Input Audio Field". n8n keeps the file in memory while it uploads, so give your instance enough memory for long mixes.

**Dates** without a time zone are read in the time zone of the workflow.

### Example workflows

- Google Drive Trigger (new file) → hearthis.at (Upload) → Slack (message with the link)
- hearthis.at Trigger (my profile) → Google Sheets (add a row)
- Schedule Trigger (every Monday) → hearthis.at (Get Statistics) → Send Email

## Compatibility

Tested with n8n 2.50.20.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [hearthis.at API documentation](https://hearthis.at/api/)

## License

[MIT](LICENSE.md)
