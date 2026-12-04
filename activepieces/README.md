# MirrorSMS piece for Activepieces

Source of the `mirrorsms` community piece: actions **Get Latest Code**, **List Messages**, **Wait for Message**,
**List Devices**, **Custom API Call**, and a **New SMS** polling trigger. Auth is a read-only API key from
https://mirrorsms.com/app#/api .

It is built inside the Activepieces monorepo: copy `mirrorsms/` to `packages/pieces/community/mirrorsms`,
add `"@activepieces/piece-mirrorsms": ["packages/pieces/community/mirrorsms/src/index.ts"]` to `tsconfig.base.json`
paths, then `npx turbo run build --filter=@activepieces/piece-mirrorsms`.

Activepieces has paused unsolicited pull requests from outside contributors, so this piece is not in their repo yet.
