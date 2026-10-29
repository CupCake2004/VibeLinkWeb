// Derived factual QA reception; numerical heads unchanged, no product scores.
export const STABLE_QA_RELEASE={
  "version": "qwen-stable-six-9fd41b661fca0d04faf8916ebac5f629ca8497fe58482b74b814762f01682f3e",
  "profileDigest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd",
  "root": "/output/private-evaluation/2026-10-26-structural-factual-1/reception/prepared/browser/",
  "headInventory": {
    "clarity": {
      "modelVersion": "qwen-contextual-366e4be65bb5038a1ee3d803f5a0823d104a669f44dd6ffc5a48ce33b8a74bea",
      "profileDigest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd",
      "activeLabels": [
        "support",
        "counter",
        "abstain"
      ],
      "quality": "unvalidated",
      "availability": "requires-browser-parity",
      "runtimePolicy": "raw-existing-thresholds-diagnostic",
      "calibrationStatus": "no-center-calibration-operating-point",
      "hasDevelopmentOperatingPoint": false,
      "runtimeAppliedCalibration": false,
      "availableDevelopmentCalibrationVersion": null
    },
    "continuity": {
      "modelVersion": "qwen-contextual-c117d78df02a608dc1367c12cac4bfb2b704a988df4bc106325fce7b71ddfea0",
      "profileDigest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd",
      "activeLabels": [
        "support",
        "counter",
        "abstain"
      ],
      "quality": "unvalidated",
      "availability": "requires-browser-parity",
      "runtimePolicy": "raw-existing-thresholds-diagnostic",
      "calibrationStatus": "center-calibrated-development-candidate",
      "hasDevelopmentOperatingPoint": true,
      "runtimeAppliedCalibration": false,
      "availableDevelopmentCalibrationVersion": "qwen-contextual-d76bd2a5b4914b0eba8f5bef7bcf202c28bae534cd78434d98c6bc5a68ae55b1"
    },
    "listening": {
      "modelVersion": "qwen-contextual-38c32a473025b0c4ee508c96575a8c8a7081752313b86445b453b9811da528a6",
      "profileDigest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd",
      "activeLabels": [
        "support",
        "counter",
        "abstain"
      ],
      "quality": "unvalidated",
      "availability": "requires-browser-parity",
      "runtimePolicy": "raw-existing-thresholds-diagnostic",
      "calibrationStatus": "unchanged-listening",
      "hasDevelopmentOperatingPoint": false,
      "runtimeAppliedCalibration": false,
      "availableDevelopmentCalibrationVersion": null
    },
    "expression": {
      "modelVersion": "qwen-contextual-e2ae5191403581068205380d0186be05ea5c21527fb92efde28f36011047f251",
      "profileDigest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd",
      "activeLabels": [
        "support",
        "abstain"
      ],
      "quality": "unvalidated",
      "availability": "requires-browser-parity",
      "runtimePolicy": "raw-existing-thresholds-diagnostic",
      "calibrationStatus": "center-calibrated-development-candidate",
      "hasDevelopmentOperatingPoint": true,
      "runtimeAppliedCalibration": false,
      "availableDevelopmentCalibrationVersion": "qwen-contextual-e4fabf75b4986fd5f60ad9511905cd26bc5e9fb34fa3ec76de7f3922a37a5cfa"
    },
    "repair": {
      "modelVersion": "qwen-contextual-aaa812168b9f13dd13c8630af469acc0681c6f5e747af789e8aa287524f89dce",
      "profileDigest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd",
      "activeLabels": [
        "support",
        "counter",
        "abstain"
      ],
      "quality": "unvalidated",
      "availability": "requires-browser-parity",
      "runtimePolicy": "raw-existing-thresholds-diagnostic",
      "calibrationStatus": "no-center-calibration-operating-point",
      "hasDevelopmentOperatingPoint": false,
      "runtimeAppliedCalibration": false,
      "availableDevelopmentCalibrationVersion": null
    },
    "reflection": {
      "modelVersion": "qwen-contextual-93d9b2326cb948601fce070b28a7120841a2e5ae7cd84c12d5413ca034fb9797",
      "profileDigest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd",
      "activeLabels": [
        "support",
        "counter",
        "abstain"
      ],
      "quality": "unvalidated",
      "availability": "requires-browser-parity",
      "runtimePolicy": "raw-existing-thresholds-diagnostic",
      "calibrationStatus": "no-center-calibration-operating-point",
      "hasDevelopmentOperatingPoint": false,
      "runtimeAppliedCalibration": false,
      "availableDevelopmentCalibrationVersion": null
    }
  },
  "centerBindings": {
    "clarity": {
      "schemaVersion": 1,
      "center": "clarity",
      "kind": "semantic-ternary",
      "policy": {
        "id": "contextual-development-rubric-3/clarity",
        "version": 3,
        "digest": "84d2f5df681b6db387e3c6d6061eebd28fbfff930f6caf2c9022dbacc628ea3f"
      },
      "rubricVersion": "contextual-development-rubric-3",
      "formatter": {
        "id": "qwen-generic-directed-dialogue-1",
        "sha256": "40698065d72cc94d7d27ebde75dba3b10c2b1a8c75494730c0e38d224d78ec17"
      },
      "profile": {
        "id": "qwen-single-unpadded-wasm-1-87df08627e5a804c",
        "digest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd"
      },
      "weights": {
        "modelVersion": "qwen-contextual-366e4be65bb5038a1ee3d803f5a0823d104a669f44dd6ffc5a48ce33b8a74bea",
        "sha256": "5e85744b4bcd3a0aa9c56cf317abe64e754eeddf9d1d24d9567a5eb51c6977a6"
      },
      "calibration": {
        "applied": false,
        "algorithmVersion": null,
        "sourceModelVersion": null,
        "artifactSha256": null,
        "thresholds": {
          "minimumProbability": 0.7,
          "minimumMargin": 0.15,
          "temperature": 1
        }
      },
      "observationVersion": null,
      "reports": {
        "acceptance": {
          "id": "six-center-diagnostic-20261025-raw-clarity",
          "version": "contextual-acceptance-typed-3",
          "digest": "2b310dabeb8b9954aafb72dee151df05ca4e3a398547431e1ebaf7e132b07212"
        },
        "arithmetic": null,
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "9444f6b1d22a41a4c35a76da565c17a27bc3142316c029250eabed7bc93193ee",
      "bindingDigest": "2cb32bda25f159f5aef4f3e4b2884825ff151bfc8635844767a993cceb4303d9"
    },
    "continuity": {
      "schemaVersion": 1,
      "center": "continuity",
      "kind": "semantic-ternary",
      "policy": {
        "id": "contextual-development-rubric-3/continuity",
        "version": 3,
        "digest": "fd51d6503727aeb4e4b6e79cd8b4f1a1bea5a9841e1bbf639403992cb4e23872"
      },
      "rubricVersion": "contextual-development-rubric-3",
      "formatter": {
        "id": "qwen-generic-directed-dialogue-1",
        "sha256": "40698065d72cc94d7d27ebde75dba3b10c2b1a8c75494730c0e38d224d78ec17"
      },
      "profile": {
        "id": "qwen-single-unpadded-wasm-1-87df08627e5a804c",
        "digest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd"
      },
      "weights": {
        "modelVersion": "qwen-contextual-c117d78df02a608dc1367c12cac4bfb2b704a988df4bc106325fce7b71ddfea0",
        "sha256": "e13b3f07e45fdfcd2f94a63f16045ae2d5123fb968dcef8ff8e01d06b5801fe6"
      },
      "calibration": {
        "applied": false,
        "algorithmVersion": null,
        "sourceModelVersion": null,
        "artifactSha256": null,
        "thresholds": {
          "minimumProbability": 0.7,
          "minimumMargin": 0.15,
          "temperature": 1
        }
      },
      "observationVersion": null,
      "reports": {
        "acceptance": {
          "id": "six-center-diagnostic-20261025-raw-continuity",
          "version": "contextual-acceptance-typed-3",
          "digest": "eb90341340c8aad6c68a64fd64449bd905ab2dbff08aa7de729d1fd1bdfa4e8a"
        },
        "arithmetic": null,
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "5570439e188861e0edc26bd9ab82cd709db0e68ea315a7c96a6740e189cf60f5",
      "bindingDigest": "bf5d1f3c20e35e567355e6f4e8fc94f935a1515ee63feb0791fa7c78acabc467"
    },
    "listening": {
      "schemaVersion": 1,
      "center": "listening",
      "kind": "semantic-ternary",
      "policy": {
        "id": "contextual-development-rubric-3/listening",
        "version": 3,
        "digest": "85f381c5a3a4bb9280704a2c2934cb5ed3d48daa29551349f8be3bc723a6ca24"
      },
      "rubricVersion": "contextual-development-rubric-3",
      "formatter": {
        "id": "qwen-generic-directed-dialogue-1",
        "sha256": "40698065d72cc94d7d27ebde75dba3b10c2b1a8c75494730c0e38d224d78ec17"
      },
      "profile": {
        "id": "qwen-single-unpadded-wasm-1-87df08627e5a804c",
        "digest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd"
      },
      "weights": {
        "modelVersion": "qwen-contextual-38c32a473025b0c4ee508c96575a8c8a7081752313b86445b453b9811da528a6",
        "sha256": "39ffeca40fd86643e9a89b9f2cbea4986b9eb6be6c378ffd1de76efbf50a0f4e"
      },
      "calibration": {
        "applied": false,
        "algorithmVersion": null,
        "sourceModelVersion": null,
        "artifactSha256": null,
        "thresholds": {
          "minimumProbability": 0.7,
          "minimumMargin": 0.15,
          "temperature": 1
        }
      },
      "observationVersion": null,
      "reports": {
        "acceptance": {
          "id": "six-center-diagnostic-20261025-raw-listening",
          "version": "contextual-acceptance-typed-3",
          "digest": "f460c86fed20168ff795eda2a07e57372ccf38462bb964ea21ee939447aeb127"
        },
        "arithmetic": null,
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "d1d7243d2864675676a0ffde77958e80c031db01dcde54ada1db1a17a237bc61",
      "bindingDigest": "6be58d192ea6a7d22ea3ee139b5a74a47683e5f154f82cb8805b9835330eca71"
    },
    "expression": {
      "schemaVersion": 1,
      "center": "expression",
      "kind": "semantic-binary",
      "policy": {
        "id": "contextual-development-rubric-3/expression",
        "version": 3,
        "digest": "baac7eb2b4e9b27c9d1244e5f0af0ffaaac12d3bd036b6c95f53d3f1d5802069"
      },
      "rubricVersion": "contextual-development-rubric-3",
      "formatter": {
        "id": "qwen-generic-directed-dialogue-1",
        "sha256": "40698065d72cc94d7d27ebde75dba3b10c2b1a8c75494730c0e38d224d78ec17"
      },
      "profile": {
        "id": "qwen-single-unpadded-wasm-1-87df08627e5a804c",
        "digest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd"
      },
      "weights": {
        "modelVersion": "qwen-contextual-e2ae5191403581068205380d0186be05ea5c21527fb92efde28f36011047f251",
        "sha256": "b61783bfd363abe965f49917e33aa7052b52291d3e11f1cf7b0836e94d655f21"
      },
      "calibration": {
        "applied": false,
        "algorithmVersion": null,
        "sourceModelVersion": null,
        "artifactSha256": null,
        "thresholds": {
          "minimumProbability": 0.7,
          "minimumMargin": 0.15,
          "temperature": 1
        }
      },
      "observationVersion": null,
      "reports": {
        "acceptance": {
          "id": "six-center-diagnostic-20261025-raw-expression",
          "version": "contextual-acceptance-typed-3",
          "digest": "13e69629db0fdb5fb3c096befb8f15d66d351082721353a5e95ff5c927940dd4"
        },
        "arithmetic": null,
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "e2422c5b98691347517215aad6d635fe97cc414f271672174894601eacdadcc5",
      "bindingDigest": "0d0f2e86a8c24d81301c494e93757ec19ec016333273e0689b541495265662af"
    },
    "repair": {
      "schemaVersion": 1,
      "center": "repair",
      "kind": "semantic-ternary",
      "policy": {
        "id": "contextual-development-rubric-3/repair",
        "version": 3,
        "digest": "edd00d064c2b3991c734f93295a5ae35fed7c81ab97d3d5c33e1dd2c46733d6c"
      },
      "rubricVersion": "contextual-development-rubric-3",
      "formatter": {
        "id": "qwen-generic-directed-dialogue-1",
        "sha256": "40698065d72cc94d7d27ebde75dba3b10c2b1a8c75494730c0e38d224d78ec17"
      },
      "profile": {
        "id": "qwen-single-unpadded-wasm-1-87df08627e5a804c",
        "digest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd"
      },
      "weights": {
        "modelVersion": "qwen-contextual-aaa812168b9f13dd13c8630af469acc0681c6f5e747af789e8aa287524f89dce",
        "sha256": "2ed4c3ded8ce320b175bbc0e39a8b1f31cabf7dbbaa4ea7be5defb30dc55769c"
      },
      "calibration": {
        "applied": false,
        "algorithmVersion": null,
        "sourceModelVersion": null,
        "artifactSha256": null,
        "thresholds": {
          "minimumProbability": 0.7,
          "minimumMargin": 0.15,
          "temperature": 1
        }
      },
      "observationVersion": null,
      "reports": {
        "acceptance": {
          "id": "six-center-diagnostic-20261025-raw-repair",
          "version": "contextual-acceptance-typed-3",
          "digest": "8b421eaf79fcc4102854c61a771d1a88b3ca7a125ed17fb95b8d4d1c9c55f7e9"
        },
        "arithmetic": null,
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "31fb62cfb948fd2047b0d7b8ceb51d6b7c5d03a2e5978b5eb4868321494ad0c3",
      "bindingDigest": "c0ab7ce9c626a1d8c17ae09935ab020a328235a1a255f39436402e93a4059add"
    },
    "reflection": {
      "schemaVersion": 1,
      "center": "reflection",
      "kind": "semantic-ternary",
      "policy": {
        "id": "contextual-development-rubric-3/reflection",
        "version": 3,
        "digest": "da15d26561e57291f6071e37ed6a06de6ab1dfa18fd590dfa8d5658a6a571a45"
      },
      "rubricVersion": "contextual-development-rubric-3",
      "formatter": {
        "id": "qwen-generic-directed-dialogue-1",
        "sha256": "40698065d72cc94d7d27ebde75dba3b10c2b1a8c75494730c0e38d224d78ec17"
      },
      "profile": {
        "id": "qwen-single-unpadded-wasm-1-87df08627e5a804c",
        "digest": "87df08627e5a804cd432a985a682ce56170c44cd59f916ddc2a25c4ddde4b0fd"
      },
      "weights": {
        "modelVersion": "qwen-contextual-93d9b2326cb948601fce070b28a7120841a2e5ae7cd84c12d5413ca034fb9797",
        "sha256": "d44ed9135ab21b4e2778e2a4f7756dbde86920e1ad984f2697ce0e5f821020d6"
      },
      "calibration": {
        "applied": false,
        "algorithmVersion": null,
        "sourceModelVersion": null,
        "artifactSha256": null,
        "thresholds": {
          "minimumProbability": 0.7,
          "minimumMargin": 0.15,
          "temperature": 1
        }
      },
      "observationVersion": null,
      "reports": {
        "acceptance": {
          "id": "six-center-diagnostic-20261025-raw-reflection",
          "version": "contextual-acceptance-typed-3",
          "digest": "6ad5484fa65644e358d6bc2dc3b939832ed662f6102f1597df17bca38747ab87"
        },
        "arithmetic": null,
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "5757827a8d9911febfd8c183b98410899974d6bf2845121e494ed7abe403121c",
      "bindingDigest": "6bb024a9e258a22898d191cb58fc2d474c0cff10f0af095a87ba244fe1777573"
    },
    "reciprocity": {
      "schemaVersion": 1,
      "center": "reciprocity",
      "kind": "structural",
      "policy": {
        "id": "turn-timing-observations-1/reciprocity",
        "version": 1,
        "digest": "d88a17992ae3cc216ee5de6bfd87c69bdb6e1d009cc920b71efa039ed601ff23"
      },
      "rubricVersion": null,
      "formatter": null,
      "profile": null,
      "weights": null,
      "calibration": null,
      "observationVersion": "turn-timing-observations-1",
      "reports": {
        "acceptance": null,
        "arithmetic": {
          "id": "structural-arithmetic-20261026-prepared-reciprocity",
          "version": "structural-arithmetic-reception-1",
          "digest": "a71e4bdae9b84431ad53a8b1b96762fc5b04ed8f1ddc5579547206868c4573f8"
        },
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "6d6ab971b583f4c8783401e7d09064da808fc4b6f8fd3870b4c7b75aa6517509",
      "bindingDigest": "6f93b98ce75db9dd014f6f9444194ef42d6c2697542f43c5dd1c40530ec29661"
    },
    "rhythm": {
      "schemaVersion": 1,
      "center": "rhythm",
      "kind": "structural",
      "policy": {
        "id": "turn-timing-observations-1/rhythm",
        "version": 1,
        "digest": "d88a17992ae3cc216ee5de6bfd87c69bdb6e1d009cc920b71efa039ed601ff23"
      },
      "rubricVersion": null,
      "formatter": null,
      "profile": null,
      "weights": null,
      "calibration": null,
      "observationVersion": "turn-timing-observations-1",
      "reports": {
        "acceptance": null,
        "arithmetic": {
          "id": "structural-arithmetic-20261026-prepared-rhythm",
          "version": "structural-arithmetic-reception-1",
          "digest": "c112c623137488dffc270ceb52885b315f475f8549d4ddbed5d39c26dc257cdb"
        },
        "interpretation": null,
        "analytics": null
      },
      "configurationDigest": "57a53ea8b320f813bf5d81af8e56c2f9f06039e2841759add2e7ffe0af7c44e8",
      "bindingDigest": "c3784a337ea088a1831ec852f9271089374a129a2f82082331e455bc9a63ee50"
    }
  },
  "reportRegistry": {
    "2b310dabeb8b9954aafb72dee151df05ca4e3a398547431e1ebaf7e132b07212": {
      "schemaVersion": 1,
      "kind": "typed-center-report-binding-1",
      "reportKind": "acceptance",
      "id": "six-center-diagnostic-20261025-raw-clarity",
      "version": "contextual-acceptance-typed-3",
      "center": "clarity",
      "configurationDigest": "9444f6b1d22a41a4c35a76da565c17a27bc3142316c029250eabed7bc93193ee",
      "sourceSha256": "3a36d7072a5d5a11ace8d930f8d53231eb6e01a6f0a461b664d1ca4c0f5b1e37",
      "independentValidation": false,
      "report": {
        "rubricVersion": "contextual-acceptance-typed-3",
        "modelVersion": "qwen-qa-diagnostic-bd21b11feb0abeb8070f3b419e3faf943de2af11eca6bfa230eaa3efece3df1c",
        "byLanguage": {
          "ro": {
            "centers": {
              "clarity": {
                "cases": 40,
                "evaluable": 29,
                "ambiguous": 11,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 0.8181818181818182,
                "macroF1": 0.5444444444444445,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 0.8,
                    "recall": 0.4,
                    "f1": 0.5333333333333333
                  },
                  "counter": {
                    "support": 9,
                    "precision": 0.5555555555555556,
                    "recall": 0.5555555555555556,
                    "f1": 0.5555555555555556
                  }
                },
                "evidencePrecision": 0.8947368421052632,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "insufficient-evaluable",
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          },
          "en": {
            "centers": {
              "clarity": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.6323529411764706,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 0.9285714285714286,
                    "recall": 0.65,
                    "f1": 0.7647058823529412
                  },
                  "counter": {
                    "support": 10,
                    "precision": 0.6666666666666666,
                    "recall": 0.4,
                    "f1": 0.5
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          }
        },
        "readyForSemanticRoEnObservations": false,
        "structural": {
          "reciprocity": {
            "arithmeticReport": null,
            "interpretationReport": null
          },
          "rhythm": {
            "arithmeticReport": null,
            "interpretationReport": null
          }
        },
        "readyForEightProductScores": false,
        "analyticsMappingReport": null
      }
    },
    "eb90341340c8aad6c68a64fd64449bd905ab2dbff08aa7de729d1fd1bdfa4e8a": {
      "schemaVersion": 1,
      "kind": "typed-center-report-binding-1",
      "reportKind": "acceptance",
      "id": "six-center-diagnostic-20261025-raw-continuity",
      "version": "contextual-acceptance-typed-3",
      "center": "continuity",
      "configurationDigest": "5570439e188861e0edc26bd9ab82cd709db0e68ea315a7c96a6740e189cf60f5",
      "sourceSha256": "3a36d7072a5d5a11ace8d930f8d53231eb6e01a6f0a461b664d1ca4c0f5b1e37",
      "independentValidation": false,
      "report": {
        "rubricVersion": "contextual-acceptance-typed-3",
        "modelVersion": "qwen-qa-diagnostic-bd21b11feb0abeb8070f3b419e3faf943de2af11eca6bfa230eaa3efece3df1c",
        "byLanguage": {
          "ro": {
            "centers": {
              "continuity": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.6157894736842104,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 0.9,
                    "recall": 0.45,
                    "f1": 0.6
                  },
                  "counter": {
                    "support": 10,
                    "precision": 0.6666666666666666,
                    "recall": 0.6,
                    "f1": 0.631578947368421
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          },
          "en": {
            "centers": {
              "continuity": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.888888888888889,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 1,
                    "recall": 0.8,
                    "f1": 0.888888888888889
                  },
                  "counter": {
                    "support": 10,
                    "precision": 1,
                    "recall": 0.8,
                    "f1": 0.888888888888889
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          }
        },
        "readyForSemanticRoEnObservations": false,
        "structural": {
          "reciprocity": {
            "arithmeticReport": null,
            "interpretationReport": null
          },
          "rhythm": {
            "arithmeticReport": null,
            "interpretationReport": null
          }
        },
        "readyForEightProductScores": false,
        "analyticsMappingReport": null
      }
    },
    "f460c86fed20168ff795eda2a07e57372ccf38462bb964ea21ee939447aeb127": {
      "schemaVersion": 1,
      "kind": "typed-center-report-binding-1",
      "reportKind": "acceptance",
      "id": "six-center-diagnostic-20261025-raw-listening",
      "version": "contextual-acceptance-typed-3",
      "center": "listening",
      "configurationDigest": "d1d7243d2864675676a0ffde77958e80c031db01dcde54ada1db1a17a237bc61",
      "sourceSha256": "3a36d7072a5d5a11ace8d930f8d53231eb6e01a6f0a461b664d1ca4c0f5b1e37",
      "independentValidation": false,
      "report": {
        "rubricVersion": "contextual-acceptance-typed-3",
        "modelVersion": "qwen-qa-diagnostic-bd21b11feb0abeb8070f3b419e3faf943de2af11eca6bfa230eaa3efece3df1c",
        "byLanguage": {
          "ro": {
            "centers": {
              "listening": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.263768115942029,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 1,
                    "recall": 0.15,
                    "f1": 0.2608695652173913
                  },
                  "counter": {
                    "support": 10,
                    "precision": 0.4,
                    "recall": 0.2,
                    "f1": 0.26666666666666666
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          },
          "en": {
            "centers": {
              "listening": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.16666666666666669,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 1,
                    "recall": 0.2,
                    "f1": 0.33333333333333337
                  },
                  "counter": {
                    "support": 10,
                    "precision": 0,
                    "recall": 0,
                    "f1": 0
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          }
        },
        "readyForSemanticRoEnObservations": false,
        "structural": {
          "reciprocity": {
            "arithmeticReport": null,
            "interpretationReport": null
          },
          "rhythm": {
            "arithmeticReport": null,
            "interpretationReport": null
          }
        },
        "readyForEightProductScores": false,
        "analyticsMappingReport": null
      }
    },
    "13e69629db0fdb5fb3c096befb8f15d66d351082721353a5e95ff5c927940dd4": {
      "schemaVersion": 1,
      "kind": "typed-center-report-binding-1",
      "reportKind": "acceptance",
      "id": "six-center-diagnostic-20261025-raw-expression",
      "version": "contextual-acceptance-typed-3",
      "center": "expression",
      "configurationDigest": "e2422c5b98691347517215aad6d635fe97cc414f271672174894601eacdadcc5",
      "sourceSha256": "3a36d7072a5d5a11ace8d930f8d53231eb6e01a6f0a461b664d1ca4c0f5b1e37",
      "independentValidation": false,
      "report": {
        "rubricVersion": "contextual-acceptance-typed-3",
        "modelVersion": "qwen-qa-diagnostic-bd21b11feb0abeb8070f3b419e3faf943de2af11eca6bfa230eaa3efece3df1c",
        "byLanguage": {
          "ro": {
            "centers": {
              "expression": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 0.8,
                "macroF1": 0.7381818181818182,
                "f1ByLabel": {
                  "support": {
                    "support": 30,
                    "precision": 0.92,
                    "recall": 0.7666666666666667,
                    "f1": 0.8363636363636363
                  },
                  "abstain": {
                    "support": 10,
                    "precision": 0.5333333333333333,
                    "recall": 0.8,
                    "f1": 0.64
                  }
                },
                "evidencePrecision": 0.92,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "abstain"
                ],
                "accepted": false,
                "reasons": [
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          },
          "en": {
            "centers": {
              "expression": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 0.7,
                "macroF1": 0.7740112994350283,
                "f1ByLabel": {
                  "support": {
                    "support": 30,
                    "precision": 0.896551724137931,
                    "recall": 0.8666666666666667,
                    "f1": 0.8813559322033899
                  },
                  "abstain": {
                    "support": 10,
                    "precision": 0.6363636363636364,
                    "recall": 0.7,
                    "f1": 0.6666666666666666
                  }
                },
                "evidencePrecision": 0.896551724137931,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "abstain"
                ],
                "accepted": false,
                "reasons": [
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          }
        },
        "readyForSemanticRoEnObservations": false,
        "structural": {
          "reciprocity": {
            "arithmeticReport": null,
            "interpretationReport": null
          },
          "rhythm": {
            "arithmeticReport": null,
            "interpretationReport": null
          }
        },
        "readyForEightProductScores": false,
        "analyticsMappingReport": null
      }
    },
    "8b421eaf79fcc4102854c61a771d1a88b3ca7a125ed17fb95b8d4d1c9c55f7e9": {
      "schemaVersion": 1,
      "kind": "typed-center-report-binding-1",
      "reportKind": "acceptance",
      "id": "six-center-diagnostic-20261025-raw-repair",
      "version": "contextual-acceptance-typed-3",
      "center": "repair",
      "configurationDigest": "31fb62cfb948fd2047b0d7b8ceb51d6b7c5d03a2e5978b5eb4868321494ad0c3",
      "sourceSha256": "3a36d7072a5d5a11ace8d930f8d53231eb6e01a6f0a461b664d1ca4c0f5b1e37",
      "independentValidation": false,
      "report": {
        "rubricVersion": "contextual-acceptance-typed-3",
        "modelVersion": "qwen-qa-diagnostic-bd21b11feb0abeb8070f3b419e3faf943de2af11eca6bfa230eaa3efece3df1c",
        "byLanguage": {
          "ro": {
            "centers": {
              "repair": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.5303030303030304,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 0.9230769230769231,
                    "recall": 0.6,
                    "f1": 0.7272727272727274
                  },
                  "counter": {
                    "support": 10,
                    "precision": 1,
                    "recall": 0.2,
                    "f1": 0.33333333333333337
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          },
          "en": {
            "centers": {
              "repair": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 0.9,
                "macroF1": 0.5288461538461537,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 1,
                    "recall": 0.6,
                    "f1": 0.7499999999999999
                  },
                  "counter": {
                    "support": 10,
                    "precision": 0.6666666666666666,
                    "recall": 0.2,
                    "f1": 0.30769230769230765
                  }
                },
                "evidencePrecision": 0.9333333333333333,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          }
        },
        "readyForSemanticRoEnObservations": false,
        "structural": {
          "reciprocity": {
            "arithmeticReport": null,
            "interpretationReport": null
          },
          "rhythm": {
            "arithmeticReport": null,
            "interpretationReport": null
          }
        },
        "readyForEightProductScores": false,
        "analyticsMappingReport": null
      }
    },
    "6ad5484fa65644e358d6bc2dc3b939832ed662f6102f1597df17bca38747ab87": {
      "schemaVersion": 1,
      "kind": "typed-center-report-binding-1",
      "reportKind": "acceptance",
      "id": "six-center-diagnostic-20261025-raw-reflection",
      "version": "contextual-acceptance-typed-3",
      "center": "reflection",
      "configurationDigest": "5757827a8d9911febfd8c183b98410899974d6bf2845121e494ed7abe403121c",
      "sourceSha256": "3a36d7072a5d5a11ace8d930f8d53231eb6e01a6f0a461b664d1ca4c0f5b1e37",
      "independentValidation": false,
      "report": {
        "rubricVersion": "contextual-acceptance-typed-3",
        "modelVersion": "qwen-qa-diagnostic-bd21b11feb0abeb8070f3b419e3faf943de2af11eca6bfa230eaa3efece3df1c",
        "byLanguage": {
          "ro": {
            "centers": {
              "reflection": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.4538461538461538,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 0.9,
                    "recall": 0.45,
                    "f1": 0.6
                  },
                  "counter": {
                    "support": 10,
                    "precision": 0.6666666666666666,
                    "recall": 0.2,
                    "f1": 0.30769230769230765
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          },
          "en": {
            "centers": {
              "reflection": {
                "cases": 40,
                "evaluable": 30,
                "ambiguous": 10,
                "independentlyAdjudicated": 0,
                "distinctConversations": 0,
                "abstentionRecall": 1,
                "macroF1": 0.6481481481481481,
                "f1ByLabel": {
                  "support": {
                    "support": 20,
                    "precision": 1,
                    "recall": 0.35,
                    "f1": 0.5185185185185185
                  },
                  "counter": {
                    "support": 10,
                    "precision": 0.875,
                    "recall": 0.7,
                    "f1": 0.7777777777777777
                  }
                },
                "evidencePrecision": 1,
                "invalidEvidenceReferences": 0,
                "activeLabels": [
                  "support",
                  "counter"
                ],
                "accepted": false,
                "reasons": [
                  "f1-below-gate",
                  "missing-independent-adjudication"
                ]
              }
            },
            "accepted": false,
            "reasons": [
              "missing-independent-adjudication",
              "insufficient-independent-conversations",
              "language-f1-below-gate",
              "clarity: blocked",
              "continuity: blocked",
              "listening: blocked",
              "expression: blocked",
              "repair: blocked",
              "reflection: blocked"
            ]
          }
        },
        "readyForSemanticRoEnObservations": false,
        "structural": {
          "reciprocity": {
            "arithmeticReport": null,
            "interpretationReport": null
          },
          "rhythm": {
            "arithmeticReport": null,
            "interpretationReport": null
          }
        },
        "readyForEightProductScores": false,
        "analyticsMappingReport": null
      }
    },
    "a71e4bdae9b84431ad53a8b1b96762fc5b04ed8f1ddc5579547206868c4573f8": {
      "schemaVersion": 1,
      "kind": "structural-arithmetic-report-binding-1",
      "reportKind": "arithmetic",
      "id": "structural-arithmetic-20261026-prepared-reciprocity",
      "version": "structural-arithmetic-reception-1",
      "center": "reciprocity",
      "configurationDigest": "6d6ab971b583f4c8783401e7d09064da808fc4b6f8fd3870b4c7b75aa6517509",
      "sourceSha256": "dff905180bc66dd83a82853302c71d37d0a159b00a0157120dfcebc2c473a4ae",
      "report": {
        "schemaVersion": 1,
        "kind": "structural-arithmetic-reception-1",
        "center": "reciprocity",
        "configurationDigest": "6d6ab971b583f4c8783401e7d09064da808fc4b6f8fd3870b4c7b75aa6517509",
        "policyDigest": "d88a17992ae3cc216ee5de6bfd87c69bdb6e1d009cc920b71efa039ed601ff23",
        "algorithmVersion": "turn-timing-observations-1",
        "activeGapMs": 1800000,
        "timingBasis": "message-send-times-not-reading-or-availability",
        "sourceDigests": {
          "calculator": "cb8871210342ca62581567148eabef9e95011cad5a1d45fc92a7c35d2517ad2b",
          "producer": "148f91f5fcbf0fda7008dbfcac11fb7e1662222a371178f636f166aad752690f",
          "statistics": "020c7c2d17f6117f45f6496a512b7bfd406b4fa068e2ec1baea1b8005046a270"
        },
        "reference": {
          "version": "structural-arithmetic-reference-1",
          "independentImplementation": true,
          "sourceSha256": "dbf6f17b894696e2e3745e975a84e62fd75438306a3ca85b021e7c702b3aab63"
        },
        "arithmetic": {
          "cases": [
            {
              "id": "empty",
              "passed": true
            },
            {
              "id": "missing",
              "passed": true
            },
            {
              "id": "one-sided",
              "passed": true
            },
            {
              "id": "bursts",
              "passed": true
            },
            {
              "id": "simultaneous",
              "passed": true
            },
            {
              "id": "active-gap-boundary",
              "passed": true
            },
            {
              "id": "even-quantiles",
              "passed": true
            },
            {
              "id": "odd-quantiles",
              "passed": true
            },
            {
              "id": "duplicate-room",
              "passed": true
            },
            {
              "id": "conflicting-room",
              "passed": true
            },
            {
              "id": "opposite-roles",
              "passed": true
            },
            {
              "id": "version-isolation",
              "passed": true
            },
            {
              "id": "privacy",
              "passed": true
            }
          ],
          "evidenceSha256": "ddfa3b106cdb4b286d82951af96e6b6438790ddaa93752033024a160f26a6efb"
        },
        "liveFlow": null,
        "interpretationAccepted": false,
        "analyticsAccepted": false,
        "productScoresEnabled": false
      }
    },
    "c112c623137488dffc270ceb52885b315f475f8549d4ddbed5d39c26dc257cdb": {
      "schemaVersion": 1,
      "kind": "structural-arithmetic-report-binding-1",
      "reportKind": "arithmetic",
      "id": "structural-arithmetic-20261026-prepared-rhythm",
      "version": "structural-arithmetic-reception-1",
      "center": "rhythm",
      "configurationDigest": "57a53ea8b320f813bf5d81af8e56c2f9f06039e2841759add2e7ffe0af7c44e8",
      "sourceSha256": "dff905180bc66dd83a82853302c71d37d0a159b00a0157120dfcebc2c473a4ae",
      "report": {
        "schemaVersion": 1,
        "kind": "structural-arithmetic-reception-1",
        "center": "rhythm",
        "configurationDigest": "57a53ea8b320f813bf5d81af8e56c2f9f06039e2841759add2e7ffe0af7c44e8",
        "policyDigest": "d88a17992ae3cc216ee5de6bfd87c69bdb6e1d009cc920b71efa039ed601ff23",
        "algorithmVersion": "turn-timing-observations-1",
        "activeGapMs": 1800000,
        "timingBasis": "message-send-times-not-reading-or-availability",
        "sourceDigests": {
          "calculator": "cb8871210342ca62581567148eabef9e95011cad5a1d45fc92a7c35d2517ad2b",
          "producer": "148f91f5fcbf0fda7008dbfcac11fb7e1662222a371178f636f166aad752690f",
          "statistics": "020c7c2d17f6117f45f6496a512b7bfd406b4fa068e2ec1baea1b8005046a270"
        },
        "reference": {
          "version": "structural-arithmetic-reference-1",
          "independentImplementation": true,
          "sourceSha256": "dbf6f17b894696e2e3745e975a84e62fd75438306a3ca85b021e7c702b3aab63"
        },
        "arithmetic": {
          "cases": [
            {
              "id": "empty",
              "passed": true
            },
            {
              "id": "missing",
              "passed": true
            },
            {
              "id": "one-sided",
              "passed": true
            },
            {
              "id": "bursts",
              "passed": true
            },
            {
              "id": "simultaneous",
              "passed": true
            },
            {
              "id": "active-gap-boundary",
              "passed": true
            },
            {
              "id": "even-quantiles",
              "passed": true
            },
            {
              "id": "odd-quantiles",
              "passed": true
            },
            {
              "id": "duplicate-room",
              "passed": true
            },
            {
              "id": "conflicting-room",
              "passed": true
            },
            {
              "id": "opposite-roles",
              "passed": true
            },
            {
              "id": "version-isolation",
              "passed": true
            },
            {
              "id": "privacy",
              "passed": true
            }
          ],
          "evidenceSha256": "ddfa3b106cdb4b286d82951af96e6b6438790ddaa93752033024a160f26a6efb"
        },
        "liveFlow": null,
        "interpretationAccepted": false,
        "analyticsAccepted": false,
        "productScoresEnabled": false
      }
    }
  },
  "releaseBindingDigest": "ce1532701164d25227624dd5e6b0331bc4ba0d976c1ca961ec7531fc904adb3e",
  "productScoresEnabled": false
};
export const STRUCTURAL_RELEASE_BINDINGS={reciprocity:STABLE_QA_RELEASE.centerBindings.reciprocity,rhythm:STABLE_QA_RELEASE.centerBindings.rhythm};
