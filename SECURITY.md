# Security policy

## Reporting a problem
Please do not open a public issue for a security problem. Use GitHub's private
"Report a vulnerability" button on the Security tab of this repository, or email the owner.
You will get an answer within a few days.

## What is in scope
The web app (sign up, sign in, sessions, admin area, photo uploads, the API) and the deployment pipeline.

## How security is handled here
See `docs/THREAT-MODEL.md` for the risks and the controls, and `docs/DEVOPS.md` for the pipeline checks
(tests, dependency audit, secret scan, CodeQL, SBOM, live-site scan).

## Supported version
Only the latest commit on `main` is supported. There are no long-lived release branches.
