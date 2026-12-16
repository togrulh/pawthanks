# Experimental photo guidance

Purpose: provide a nonblocking possible-blur notice when a shelter chooses a campaign image. Not a quality certificate, need score, health assessment or fundraising predictor.

Frozen ImageNet MobileNetV3-small 576-dimensional embedding + StandardScaler/LogisticRegression(C=1). Original fitted parameters; no third-party target-trained head. Threshold 0.58155276 selected on calibration, never on test. Probabilities are not calibrated.

| Partition | Rows | Role |
|---|---:|---|
| Training |5946| Fit scaler and classifier |
| Calibration |1983| Select operating threshold |
| Test |1983| Score once after freezing threshold |

Test AUC 0.834323 ; AP 0.321778. Constant baselines: AUC 0.5 / AP 0.065557. Warnings: 81, including 30 true and 51 false; missed blur 100; true negatives 1,802. Precision 37.04%(95% Wilson 27.33–47.92%), recall 23.08%. The calibration precision target was NOT achieved on test. Do not change the threshold based on these results or claim production qualification.

Data and previous source-informed results were explored before this split. Exact feature groups miss nonidentical near duplicates and unknown shared animals/rescuers. No independent fresh human blur labels or measured donation outcomes exist. One owner acknowledgement is not an independent impact study.

Runtime: browser CPU/WASM, one thread in a worker. Model-load failure returns unavailable; choosing a valid photo remains possible. Raw input images are not uploaded during checking. Creating a campaign explicitly uploads a normalized metadata-stripped JPEG. The source image is decoded by the browser, which can introduce minor decoder differences.

PIL sampling parity on 3 synthetic fixtures:exact Float32 tensors. Public-domain sample Python/WASM parity:max embedding difference 2.861e-6 and probability difference 1.339e-9. One historical Paw image had independently reproduced CPU embeddings cosine 0.999999979 against rounded source features; this is extraction parity evidence, not population accuracy. The full 9,912 feature bank has not been independently re-extracted.

Input provenance and license notices:NOTICE.md. Data and model must not be used to claim who deserves aid, whether an animal is sick, or how much a campaign will raise.
