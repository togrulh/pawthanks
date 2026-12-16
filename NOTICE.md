# Attribution and release scope

PawThanks is an independent noncommercial PetFinder AI Fur Good research prototype. It is not affiliated with PetFinder.my and does not access its live website or production endpoints.

The app and original training code are MIT licensed. Written project documentation is CC BY 4.0, excluding third-party materials. No competition CSV, row-level embeddings, source pet photographs, personal data or private campaign database is redistributed here.

The fixed ImageNet MobileNetV3-small backbone was exported by david vib, Fur Boost: photo embeddings, notebook v3 / script383410363. The public source notebook explicitly exports this ONNX file and labels its notebook Apache 2.0. The pinned ONNX SHA256 is ee0052fbe9cb7b2e69bfaca19c2b04cc4bcf69838b4ae15a48ff4a6ff06e14ab. No third-party target-trained prediction head is used. Torchvision source/architecture is BSD 3-Clause; its notice and the Apache license accompany the export.
https://www.kaggle.com/code/davidvib/fur-boost-photo-embeddings
https://github.com/pytorch/vision/blob/main/LICENSE

The 576 linear coefficients and intercept are fitted by the included original training program on authorized competition inputs. Training uses these inputs solely for noncommercial competition research. The raw input data remains subject to its original competition terms and is not licensed by this repository. Review the competition rules before obtaining or using those inputs.
https://www.kaggle.com/competitions/petfinder-ai-fur-good/rules

ONNX Runtime Web is MIT licensed by Microsoft; its notice is in third_party/ONNXRUNTIME-MIT.txt. A pinned runtime is copied from the npm dependency during build, not fetched from an unpinned CDN. The bilinear transform was implemented for documented PIL RGB Resize/CenterCrop numerical parity and checked against Pillow on deterministic synthetic fixtures.

The sample photo is Domestic Cat.jpg by Halved sandwich, Wikimedia Commons, public domain. It was resized and metadata removed. It is not a verified beneficiary or a donation record.
https://commons.wikimedia.org/wiki/File:Domestic_Cat.jpg

Visitors may upload only material they have permission to publish. Campaign content and simulated support records are visible to anyone holding their URLs. Use fictional information and nicknames. No real payments, payment details or transfers are supported.
