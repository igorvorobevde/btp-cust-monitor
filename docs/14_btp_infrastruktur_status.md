# 14 – BTP infrastructure: open points with HYDAC Basis

Stand 07.12.2026. Sources: mail "Kundenmonitor BTP – Offene Punkte" (02.12.2026) and Uli Schröter's answer (03.12.2026), read-only check of the DEV subaccount in the BTP cockpit (03.12.2026), Teams recap of the call "BTP Infra für Customer Monitor: Offene Punkte" (04.12.2026, AI-generated – details unverified).

## 1 What the DEV subaccount shows (03.12.2026)

| Topic | Finding |
|---|---|
| Subaccount | `DEV`, subdomain `dev-hydac`, AWS Frankfurt, global account HYDAC International GmbH |
| Space | `webshop_cust_mon`, empty; members: Igor Vorobev (Space Developer), Anne-Marie Prast, Uli Schröter |
| Memory | **Available Memory: 768 MB.** The 4 GB is the org quota; the space `dev` uses 3.25 GB of it. No space quotas defined. |
| Cockpit rights | Connectivity (Destinations, Certificates, Trust, Cloud Connectors) visible. No Security menu, no Entitlements. |
| Role collections (from Uli's screenshot, list filtered by "d") | `Business_Application_Studio_Developer`, `Connectivity and Destination Administrator` |
| Cloud Connector | One active connection (default location). `s4.qas:443` → `de-szr-sapq4h.hydac.int:8400`, Reachable, `/sap/opu/odata/sap/API_BUSINESS_PARTNER/` with sub-paths. `gitlab.hydac.int:443` is mapped too. |
| Destination `S4_QAS` | OnPremise, `http://s4.qas:443`, sap-client 100, BasicAuthentication, user `API-HV-IT` |
| Other destinations | `sap_odata_q4h` (not inspected), `Hydac_Gitlab` |
| Services in the space | HANA Schemas & HDI Containers, XSUAA, Destination, Connectivity, HTML5 Application Repository are offered. Job Scheduling and the new Audit Log Service are not. |

## 2 Status of the open points after the call (04.12.2026)

| Point | Status |
|---|---|
| A1 HANA Cloud instance mapping | Checked together: the environment instance ID matches, no change made. Only the first HDI deploy will prove it. |
| A2 Permissions | Uli offered the Launchpad admin role; configuration under the Vier-Augen-Prinzip with Uli or Anne. Role collections in DEV (security admin) not covered in the recap. |
| A3 Memory | Not resolved. Quota figures looked inconsistent; Igor asks Gregor which Cloud Foundry plan applies. The 768 MB still stands. |
| B Q4H | Cloud Connector and path are in place. Dedicated technical user and principal propagation not covered in the recap. |
| C Work Zone | Content provider approach confirmed: develop and deploy in DEV, the Launchpad (CFLPDEV) consumes the app as remote content provider. No developer role needed in CFLPDEV. |
| D1 GitLab | Unclear: the recap says mailbox access via Tatjana; Uli's mail suggested the purplecat address via Leon Barth (CIS). |
| D2/D3 CI/CD, Cloud Transport Management | Open. `ctms-hydac` may be reused. Uli contacts the consultant who set up Transport Management for the Integration Suite; Igor checks the CI/CD entitlement. |
| E Landscape | HYDAC decides internally on the two-tier versus three-tier subaccount structure and on bundling the services. Not urgent. |

## 3 Follow-ups

| Who | What |
|---|---|
| Igor | Deployment test in DEV, report blockers |
| Igor | Ask Gregor about the Cloud Foundry plan and quota |
| Igor | Written summary to the participants |
| Igor, Uli | Launchpad admin role or support for the content provider configuration (with Anne) |
| Igor, Uli | Cloud Integration roles with Daniel in a joint call (separate topic, not the monitor) |
| Uli | Subaccount architecture and governance internally (with Peter) |
| Uli | Consultant for Cloud Transport Management and CI/CD |

## 4 Still to raise with HYDAC

- Dedicated technical user in Q4H for the monitor (only `API_BUSINESS_PARTNER`) instead of `API-HV-IT`.
- Who assigns the Kundenmonitor role collections in DEV after a deployment.
- Whether DEV has a Work Zone or Launchpad subscription: the app uses the managed approuter (`mta.yaml` has no approuter of its own), which is needed to open the app from DEV → HTML5 Applications before the Work Zone integration. The cockpit home page showed a `SAPLaunchpadSMS` tile for DEV; the subscription itself was not verified.
- Same IdP trust in DEV and CFLPDEV for single sign-on through the content provider (not checked).

## 5 Blocker for the deployment test

`mta.yaml` sets no memory values. With the defaults the service asks for 1024 MB (Cloud Foundry default) and the DB deployer for 256 MB (deploy-service default for type `hdb`, not looked up), about 1.28 GB against 768 MB available. With `memory: 256M` on `kundenmonitor-btp-srv` and `kundenmonitor-btp-db-deployer` the deploy would need about 512 MB and fit. Not changed yet – deployment changes need confirmation (CLAUDE.md).
