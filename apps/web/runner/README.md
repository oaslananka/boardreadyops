# Check machine

The image of the machine that `/try` and "Check now" use. It holds KiCad, Node.js and the
published `boardreadyops` package, and runs as an unprivileged user in a
[Vercel Sandbox](https://vercel.com/docs/sandbox) with no network. The web app starts one
machine for each check and removes it afterwards.

## Publish a new image

After a release, from this folder, in a directory linked to the Vercel project:

```sh
vercel vcr login docker
vercel vcr build docker . board-runner:<version> --push -- --build-arg BOARDREADYOPS_VERSION=<version>
```

Then set the new version as `DEFAULT_IMAGE` in `apps/web/lib/board-check/machine.ts`, or
set `BOARDREADYOPS_RUNNER_IMAGE` on the deployment. Keep the old image until the new one
serves checks.

## Limits

The hosting plan bounds machine time. When it is used up, a new check fails with a message
and nothing is charged. Each running instance also limits how many checks one caller starts.
