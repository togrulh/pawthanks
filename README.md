# PawThanks

A noncommercial shelter campaign demo with experimental on-device photo guidance, simulated supporter attempts and a post-support thank-you card.

**Live:** https://pawthanks-demo.courteouscouch3.chatgpt.site

**No real payments.** Use fictional information and photographs you have permission to publish. Anyone with a campaign or receipt URL can view it. This is an independently built competition prototype, not an official PetFinder.my service.

## Run the app locally

Requires Node 22 or newer and npm. No payment provider, paid API or GPU is needed.

```sh
npm ci
node scripts/prepare-vendor.mjs
npx wrangler d1 migrations apply DB --local
npm run dev
```

Open http://127.0.0.1:8790. Use the sample photo, create a campaign, try a failed support attempt, explicitly start a new attempt, complete simulated support and download the card. Static model/runtime files must be copied for local development; run `node scripts/prepare-vendor.mjs` after npm ci. `npm run build` copies the pinned runtime to deployment output automatically.

Campaigns use D1 and photos use R2; the local emulator has its own store. Production migrations are schema-only and run before deployment. No private/local database is included. The Site binding manifest belongs to the current hosted demo; a standalone Cloudflare deployment must configure its own D1/R2 resources and credentials. Do not use another owner's project bindings.

## Model and reproducibility

See [notebooks/pawthanks.ipynb](notebooks/pawthanks.ipynb), [training/train_blur.py](training/train_blur.py), [training/validation.json](training/validation.json), and [MODEL_CARD.md](MODEL_CARD.md). The notebook lists the two Kaggle inputs to attach. It checks exact IDs, source hashes, group separation and export parity. It outputs aggregate metrics and fitted coefficients only.

```sh
python -m pip install -r training/requirements.txt
python training/train_blur.py --train-csv YOUR_AUTHORIZED_TRAIN_CSV --features YOUR_AUTHORIZED_FEATURES --ids YOUR_AUTHORIZED_IDS --output model_results
```

Raw competition CSVs, feature banks, source pet photos and IDs are deliberately absent. Obtain them only through Kaggle after accepting the rules. The fixed backbone export is from davidvib/fur-boost-photo-embeddings v3. We fit our own head. See NOTICE.md and third_party for upstream licenses.

The browser worker uses single-thread CPU/WASM, not a cloud AI API. Pixel sampling matches the PIL bilinear/crop transform on synthetic fixtures. The public-domain sample matched Python-versus-WASM inference within 0.002 embedding difference and 0.001 score difference; browser JPEG decoders can still differ. A failed model load is explicitly unavailable and does not block a valid photo.

## Validation and limitations

Internal split: train 5,946 / calibration 1,983 / test 1,983. Test ROC AUC 0.8343, AP 0.3218 versus constant baseline AP 0.0656. At the frozen calibration operating point, 30/81 warnings are true (37.0% precision), recall30/130 (23.1%). The precision target did not generalize to test. Do not use this as a quality certificate or retune on this test set. All data had been explored previously; this is not an independent external benchmark. No revenue, health, need, animal identity or causal photo-edit effects are predicted.

Run `npm test` for the actual immutable client-operation journal and Worker cases. Exact keys and payloads protect repeated requests; conflicting retries fail. Native same-origin Web Locks and working browser storage are required for sending attempts. Full storage erasure cannot recover identity. Server state and recovery endpoints allow response-loss recovery. Failed support adds nothing and has no thank-you receipt. Only an explicit new attempt can support again.

## Budget and safeguards

No paid API, GPU or upgrade was used for this demo. It is capped at 200 campaigns and 5,000 support attempts, with photos normalized below 1 MB. This limits application storage, not every possible traffic abuse. The prototype has no verified-shelter onboarding or production payment moderation; add those before handling real donations.

For 1,000 active users/month, the existing hosted demo has USD 0 incremental service expenditure. An independent deployment should budget USD 5/month for Workers Paid, since the Free 10 ms CPU request cap has not been certified for uploads. D1/R2 usage assumptions of 20 MB photos and 1,000 support attempts are within included tiers. Browser inference has no server AI charge but consumes visitor CPU and about 19 MB of cached runtime/model download. This is not an unlimited-free guarantee. Current rates: [Workers](https://developers.cloudflare.com/workers/platform/pricing/), [D1](https://developers.cloudflare.com/d1/platform/pricing/), [R2](https://developers.cloudflare.com/r2/pricing/).

Illustration only, consistently in USD: 1,000 visitors x 5% conversion x USD 5 average support = USD 250 gross; USD 245 after USD 5 hosting, before unestimated processor fees. Observed real funds = USD 0. Conversion and willingness to pay are unvalidated. App demo amounts use AZN, separately from this illustrative USD scenario.

One owner has reviewed the demo and briefly acknowledged it. No independent donor/shelter study or willingness-to-pay result is claimed.

## License

Original app/training code: MIT. Original written project documentation: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Third-party assets retain their licenses; input data remains under its own competition agreement. See NOTICE.md.
