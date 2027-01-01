From https://ui.tosijs.net/doc-site-system/#previewtunnel--the-live-workspace

#### `preview.tunnel` — the live workspace

The static preview publishes a _snapshot_. `preview.tunnel` publishes the **running dev
server on your machine**, at an authenticated public URL, so you can read and edit real
source from a phone or a borrowed laptop. The box does no compute — it terminates TLS and
routes — which is what lets one small VPS front many projects.

```typescript
preview: {
  host: 'me@vps.example.com',
  path: '/srv/preview/my-project',
  url:  'https://my-project.dev.example.com',        // static snapshot
  tunnel: {
    url: 'https://my-project.edit.dev.example.com',  // live workspace
  },
}
```

Two hostnames, because the postures genuinely differ:

| host                             | what it is                    | gate            |
| -------------------------------- | ----------------------------- | --------------- |
| `<project>.dev.example.com`      | read-only snapshot, shareable | invite cookie   |
| `<project>.edit.dev.example.com` | live workspace, yours         | session, always |
