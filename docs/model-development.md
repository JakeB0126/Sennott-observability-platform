# Sennott model development

The study asked whether a fixed set of sixth-floor sensors could reconstruct temperatures elsewhere in Sennott Square. The research recommendation was to keep testing the **36-installation-role** set for room-level prediction, not to remove sensors. It reached **0.661°F mean and 1.071°F worst room-season MAE** across 12 supported comparisons. Room 6205 missed the 1°F target, and winter cluster 3 could not be validated. The dashboard uses separately fitted, simpler models for two rooms; see [Dashboard integration](dashboard-integration.md).

## Data and validation

| Stage | Summer 2025 | Winter 2025–26 |
| --- | --- | --- |
| Study window | Jun 1–Aug 31 (2,208 hours) | Dec 1–Feb 28 (2,160 hours) |
| Development | Jun 1–Aug 3 (1,536 hours) | Dec 1–Jan 31 (1,488 hours) |
| Historical comparison | Aug 4–31 (672 hours) | Feb 1–28 (672 hours) |

The windows cover distinct heating/cooling conditions and usable archived data. They were pooled for model development and placement selection, not treated as two independently selected installations. The corrected inventory retained 53 minute-level sensor histories and one legacy quarter-hour history; none disappeared from the coverage accounting. A minute-based hourly temperature or humidity mean requires at least 54 valid observations for that channel. The supplemental legacy history is reported separately (three measured quarters required) rather than blended into the minute training panel. An installation role represents a sensor position; replacement devices can have different histories and coefficients for the same role. Unresolved area assignments never stand in for verified individual rooms.

Three expanding development folds train on the first 40%, 60% and 80% of dates within **each** season and validate on the next 20%. Room-season support requires at least 168 out-of-fold scored hours over seven dates, with at least two folds having 48 hours over two dates; the comparison separately requires 168 scored hours over seven dates. Fits use only qualified training targets; missing measured targets are never imputed. The August/February archive had already been inspected, and pooled summer evaluation uses winter development from later in calendar time. These are retrospective comparisons, not an untouched test or proof of forward performance. A separate inherited-panel summer-only sensitivity does not validate the final placement.

## Clustering and reference temperatures

The earlier refinement compared absolute levels, daily shape, combined indoor, weather-response, and physical representations, using Ward and average linkage at four or six clusters. That exploration selected a six-cluster average-linkage description for the full development profile. The **final placement study** instead needed a membership that did not change between folds. It selected and froze **Ward with four clusters**, fitted on the first 40% of both seasons' development dates only.

The final indoor feature vectors describe temperature and RH using mean, standard deviation, 10th/90th percentiles, and 24 hourly deviations from the seasonal mean. Each qualifying season contributes equally to a location's profile. Features are centered and scaled across the training locations; absolute and daily feature groups are divided by the square root of their respective column counts so the longer daily block does not dominate just by its size. Missing profile columns are filled with their training-column mean. Ward merges the pair of groups with the smallest increase in within-cluster squared variation. Four clusters had the best early/late assignment stability (adjusted Rand index **0.743**, versus **0.310** for Ward with six; silhouette **0.326**). These are statistical groupings, not verified HVAC zones.

| Cluster | Individually mapped rooms | Summer mean °F (hours) | Winter mean °F (hours) |
| --- | --- | ---: | ---: |
| C1 | 6107, 6117, 6119, 6203, 6309, 6317 | Not defined | 66.29 (1,625) |
| C2 | 6110, 6127, 6129, 6131, 6133, 6139, 6205, 6209, 6211, 6408, 6412, 6419, 6421, 6803 | Not defined | 69.11 (1,833) |
| C3 | 6101, 6103, 6104, 6105, 6111, 6141, 6143, 6145, 6148, 6215, 6305, 6307, 6329, 6405, 6423, 6427, 6429, 6503, 6507, 6512, 6514 | 71.31 (2,138) | 68.91 (1,031; descriptive only) |
| C4 | 6113 | 76.59 (2,194) | 64.09 (2,157) |

The two uncertain areas (6401/6403 and 6412/6414) clustered with C3 but did not contribute to reference averages. Room 6313 lacked anchor support and was not clustered, but remained an individual prediction target. C1/C2 had winter-qualifying members and no summer-qualifying members in the anchor; a combined-season fit does not make both seasons available for every sensor. For each hour the reference first averages available histories within a room, then weights rooms equally, requiring at least 80% of that cluster's fixed seasonal members (rounded up). C3 had enough winter reference hours to describe its temperature, but not qualifying out-of-fold evidence to validate its winter predictor.

The table summarizes observed references across the full study windows, **not model errors**. Compare clusters on the same hours rather than subtracting unpaired seasonal averages. On overlap, summer C4 was **5.20°F warmer than C3** (2,138 hours). Winter gaps were C2−C1 **2.76°F** (1,600), C3−C1 **1.57°F** (885), C1−C4 **3.71°F** (1,625), C2−C3 **1.40°F** (904), C2−C4 **6.11°F** (1,833), and C3−C4 **4.23°F** (1,030). The C3 winter comparisons are descriptive.

## Prediction and tuning

The selected research temperature model is regularized linear regression fitted **per target sensor history**. Coefficients are specific to that history; the model specification is shared. It minimizes season-weighted squared error plus an L2 penalty on the coefficients (`alpha=100`, intercept unpenalized). Supported seasons contribute equal total weight, and weighted centering and scaling use only training data. Inputs include Pittsburgh clock harmonics, weekend and season; allowed peer temperature and RH; ERA5 outdoor temperature, RH and radiation at 0, 6 and 24 hours; physical peer summaries; and solar/bearing interactions. It excludes the entire target room, including replacements and overlapping-location proxies. Gates require training coverage; allowed missing peer values use training means and missingness indicators. An estimate with weak or absent support can be withheld rather than presented as a reliable fallback.

The development screen compared 21 specifications on matched obligations. It ranked temperature methods by the number of room-season errors over 1°F, then worst and mean error. In the fixed-26 matched comparison, adding weather, then solar, then physical summaries improved mean MAE by **0.001°F**, **0.015°F**, and **0.057°F** respectively against the relevant preceding baseline. Restricting the model to only adjacent peers, facade peers, nearest six, or same-cluster peers performed worse than unrestricted indoor ridge; three-factor compression also worsened error. No unverified HVAC zoning was added. These are conditional feature comparisons, not causal rankings. RH was exploratory; the selected RH model uses peer humidity with ridge alpha 10, and there was no humidity acceptance target.

## Choosing which sensors to retain

Greedy search chose sensors, not cluster memberships. The study compared coverage baselines, forward and backward paths, and local swaps. It refitted each candidate using only its allowed inputs, required a retained individually mapped location in each eligible cluster, and kept mandatory unsupported positions. It evaluated 296 distinct subsets and froze six finalists before the historical comparison. Keeping a sensor removes the room's prediction obligation only when it is measured directly; it never earns zero model error.

| Goal used to choose the set | Retained roles / historical sensor records | Hidden rooms scored (summer / winter) | Cluster mean / worst MAE °F | Individual-room mean / worst MAE °F |
| --- | ---: | ---: | ---: | ---: |
| Predict cluster averages | 17 / 19 | 12 / 30 | 0.704 / 0.831 | 1.117 / 2.547 |
| Predict individual rooms | 36 / 38 | 1 / 11 | 0.333 / 0.634 | 0.661 / 1.071 |
| Meet both goals | Same 36-role set | 1 / 11 | 0.333 / 0.634 | 0.661 / 1.071 |

Cluster error compares a prediction with its **own** cluster's reference for the same hour; room error compares a room model with that room's qualified measured temperature. Comparing a cluster estimate to a member room's observation is a separate representativeness check, not room-model error. The cluster metric covers three supported, non-direct cluster-season targets; it does not include winter C3. Room MAE is averaged across supported room-season pairs, with equal history weights inside a room. Worst MAE is the worst supported room-season, not the largest single-hour error. Missing or unsupported outcomes remain visible.

The 36-role layout is the strongest tested room-level candidate, not a mathematical minimum or a pass for every room. Focused validation found that losing the 6141 input raised 6205's February MAE from **1.071°F to 2.810°F**. A separately refitted backup reduced that outage result to **1.017°F**, still above target. Directly retained 6113 had **9.130°F** MAE in the test that hid its sensor. Neither placement nor the backup is established as safe for deployment.

## Sources and reproduction

- The [data repository](https://github.com/JakeB0126/building-observability-data) is the research source. In the corrected research checkout, see `model-refinement-2026-11-18/`, `subset-selection-2026-11-18/`, and `focused-validation-2026-11-18/` under `analyses/phase-2/`. The latter's `prepared/anchor_clusters.json`, `prepared/fixed_references.npz`, and `results/fixed_cluster_reference_definitions.csv` supply the membership and observed means above. The corrected inputs and these workspaces are not in the data repo's GitHub main; a clean clone alone cannot reproduce training.
- The platform retains the [model exporter](../backend/prediction/export_model.py), [6105 artifact](../backend/prediction/model.json), and [6107 artifact](../backend/prediction/model-6107.json), including feature order, fills, coefficients, input hashes and reference predictions. See the [original pilot record](https://github.com/JakeB0126/Sennott-observability-platform/blob/e4eafaa6ffdd8a59b8840871eb9d2ddb4ac70594/docs/prediction-pilot.md) for dated parity and trial evidence.
