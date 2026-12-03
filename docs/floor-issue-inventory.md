# Sixth-floor temperature coverage

[Shared rule definitions, demo window and decisions](floor-issue-policy.md)

The corrected inventory contains **47 historical sensor assignments across 43 sixth-floor rooms**. High denotes a confirmed assignment (28); medium denotes a supported individual-room assignment (19). The final eleven rows are diagnostics: six unresolved registry histories and five discovered devices outside the registry. None contributes to the room totals. The audit excludes the assigned fifth-floor room 5390 and the explicitly floor-five collector device. The corrected registry leaves legacy 1169 unresolved. A filename alone cannot settle its location.

The private 50-entry deployment registry and 18-row confirmation file matched the hashes of the data repo’s reviewed evidence. All 50 original room claims can be traced in the corrected registry. Three (0F29, 3310 and 502D) remain unassigned after evidence review. All 18 explicit confirmations matched a single corrected assignment by device and model where needed. Room 6317’s 1F17 has 6,317 local historical buckets and no matching Azure sensor identity. Rooms 6110, 6317, 6329 and 6514 each retain two independent sensor histories. Device keys identify registry records and may include legacy aliases. Local and Azure counts overlap; do not add them.

Window [2026-12-01 18:00, 2026-12-02 18:00) Pittsburgh. Recent counts are valid aligned quarter-hours out of 96. Historical columns count valid buckets before the window, separately for Azure and local PostgreSQL. Azure date spans use Pittsburgh dates and can contain gaps. Stable IDs belong to the local mapping registry. Status is the latest explicit local poll as of the audit.

| Sensor ID | Device key | Room / assignment | Recent | Azure history (span) | Local history | Poll (Pittsburgh) | Verified target |
|---:|---|---|---:|---|---:|---|---|
| 44 | H5100-488D | 6101 · high | 0 | 36,485 (2025-02-21–2026-03-23) | 36,507 | Offline 12-02 18:00 | — |
| 48 | H5100-2F72 | 6103 · high | 0 | 36,486 (2025-02-21–2026-03-23) | 36,511 | Offline 12-02 18:00 | — |
| 32 | H5100-7448 | 6104 · high | 0 | 38,412 (2025-02-21–2026-09-15) | 38,445 | Offline 12-02 18:00 | — |
| 50 | H5100-4520 | 6105 · medium | 0 | 34,679 (2025-02-21–2026-03-23) | 34,710 | Offline 12-02 18:00 | Yes · 6105 |
| 16 | H5100-486E | 6107 · high | 95 | 22,273 (2025-10-29–2026-12-01) | 21,142 | Online 12-02 18:00 | Yes · 6107 |
| 3 | H5100-171D | 6110 · high | 0 | 14,552 (2025-10-20–2026-07-06) | 14,778 | Offline 12-02 18:00 | — |
| 25 | H5100-603C | 6110 · medium | 0 | 14,550 (2025-10-20–2026-03-23) | 14,774 | Offline 12-02 18:00 | — |
| 11 | H5100-332A | 6111 · medium | 0 | 34,991 (2025-02-21–2026-03-23) | 35,023 | Offline 12-02 18:00 | — |
| 14 | H5100-3E7C | 6113 · high | 0 | 37,807 (2025-02-21–2026-09-29) | 37,857 | Offline 12-02 18:00 | — |
| 13 | H5100-3A36 | 6117 · medium | 0 | 13,183 (2025-10-29–2026-03-23) | 13,925 | Offline 12-02 18:00 | — |
| 35 | H5110-2B65 | 6119 · medium | 0 | 12,876 (2025-11-05–2026-09-05) | 13,350 | Offline 12-02 18:00 | — |
| 34 | H5110-0A34 | 6127 · medium | 96 | 28,224 (2025-11-07–2026-12-01) | 24,984 | Online 12-02 18:00 | — |
| 36 | H5110-2F1A | 6129 · medium | 0 | 14,519 (2025-11-06–2026-04-10) | 14,833 | Offline 12-02 18:00 | — |
| 37 | H5110-3565 | 6131 · medium | 96 | 30,749 (2025-11-06–2026-12-01) | 25,195 | Online 12-02 18:00 | — |
| 26 | H5100-6272 | 6133 · medium | 0 | 22,620 (2025-10-29–2026-08-21) | 22,758 | Offline 12-02 18:00 | — |
| 6 | H5100-2148 | 6139 · medium | 0 | 19,338 (2025-10-20–2026-07-22) | 19,768 | Offline 12-02 18:00 | — |
| 33 | H5100-765B | 6141 · high | 0 | 43,950 (2024-11-11–2026-08-28) | 47,156 | Offline 12-02 18:00 | — |
| 8 | H5100-2D60 | 6143 · medium | 96 | 52,214 (2024-11-12–2026-12-01) | 50,324 | Online 12-02 18:00 | — |
| 5 | H5100-1F65 | 6145 · high | 0 | 45,549 (2024-11-11–2026-09-09) | 51,271 | Offline 12-02 18:00 | — |
| 46 | H5100-0D3B | 6148 · high | 0 | 30,649 (2025-02-21–2026-02-02) | 30,889 | Offline 12-02 18:00 | — |
| 28 | H5100-6418 | 6203 · high | 96 | 25,889 (2025-02-24–2026-12-01) | 22,816 | Online 12-02 18:00 | — |
| 12 | H5100-3986 | 6205 · medium | 0 | 19,057 (2025-10-27–2026-07-12) | 19,101 | Offline 12-02 18:00 | — |
| 19 | H5100-5194 | 6209 · medium | 0 | 21,115 (2025-10-20–2026-07-30) | 21,341 | Offline 12-02 18:00 | — |
| 39 | H5110-3333 | 6211 · medium | 96 | 31,034 (2025-11-06–2026-12-01) | 25,188 | Online 12-02 18:00 | — |
| 21 | H5100-561E | 6215 · high | 96 | 45,459 (2025-02-24–2026-12-01) | 42,543 | Online 12-02 18:00 | — |
| 4 | H5100-1F3B | 6305 · high | 96 | 39,569 (2025-02-24–2026-12-01) | 34,624 | Online 12-02 18:00 | — |
| 15 | H5100-4828 | 6307 · high | 96 | 47,405 (2025-02-24–2026-12-01) | 45,547 | Online 12-02 18:00 | — |
| 24 | H5100-5D7D | 6309 · medium | 96 | 25,752 (2025-10-20–2026-12-01) | 23,075 | Online 12-02 18:00 | — |
| 38 | H5110-6073 | 6313 · high | 96 | 27,675 (2025-10-20–2026-12-01) | 21,953 | Online 12-02 18:00 | — |
| 27 | H5100-640F | 6317 · high | 96 | 15,255 (2025-10-20–2026-12-01) | 11,485 | Online 12-02 18:00 | — |
| 53 | H5100-1F17 | 6317 · high | 0 | No Azure identity | 6,317 | Unknown | — |
| 29 | H5100-651E | 6329 · high | 96 | 49,174 (2024-11-11–2026-12-01) | 48,850 | Online 12-02 18:00 | — |
| 30 | H5100-6E5A | 6329 · high | 96 | 49,157 (2024-11-11–2026-12-01) | 48,893 | Online 12-02 18:00 | — |
| 41 | H5100-3723 | 6405 · high | 0 | 37,946 (2025-02-24–2026-08-02) | 38,183 | Offline 12-02 18:00 | — |
| 17 | H5100-4F0E | 6408 · medium | 0 | 14,300 (2025-10-20–2026-03-23) | 14,773 | Offline 12-02 18:00 | — |
| 2 | H5100-1513 | 6412 · high | 0 | 14,574 (2025-10-20–2026-09-05) | 14,873 | Offline 12-02 18:00 | — |
| 18 | H5100-4F2B | 6419 · medium | 0 | 14,240 (2025-10-21–2026-03-23) | 14,681 | Offline 12-02 18:00 | — |
| 49 | H5100-4506 | 6421 · medium | 0 | 14,280 (2025-10-21–2026-03-23) | 14,681 | Offline 12-02 18:00 | — |
| 23 | H5100-5C73 | 6423 · high | 0 | 42,273 (2024-11-11–2026-09-05) | 47,146 | Offline 12-02 18:00 | — |
| 45 | H5100-3E45 | 6427 · high | 0 | 36,488 (2025-02-21–2026-03-23) | 36,519 | Offline 12-02 18:00 | — |
| 43 | H5100-2E62 | 6429 · high | 0 | 36,492 (2025-02-21–2026-07-31) | 36,515 | Offline 12-02 18:00 | — |
| 9 | H5100-304A | 6503 · high | 0 | 40,693 (2025-02-21–2026-08-28) | 40,931 | Offline 12-02 18:00 | — |
| 7 | H5100-295B | 6507 · high | 96 | 55,686 (2024-11-11–2026-12-01) | 55,544 | Online 12-02 18:00 | — |
| 31 | H5100-6F37 | 6512 · high | 96 | 49,385 (2024-11-11–2026-12-01) | 48,886 | Online 12-02 18:00 | — |
| 20 | H5100-5196 | 6514 · high | 0 | 14,187 (2024-11-11–2025-08-07) | 19,733 | Offline 12-02 18:00 | — |
| 40 | H5110-5196 | 6514 · high | 96 | 28,918 (2025-11-05–2026-12-01) | 23,103 | Online 12-02 18:00 | — |
| 22 | H5100-5B73 | 6803 · medium | 0 | 14,574 (2025-10-20–2026-03-23) | 14,772 | Offline 12-02 18:00 | — |
| 10 | H5100-3310 | uncertain room assignment | 0 | 36,482 (2025-02-21–2026-03-23) | 36,515 | Offline 12-02 18:00 | — |
| 42 | H5100-502D | provisional location set | 0 | 38,109 (2025-02-24–2026-08-06) | 38,342 | Offline 12-02 18:00 | — |
| 47 | H5100-0F29 | provisional location set | 96 | 34,675 (2025-02-21–2026-12-01) | 31,105 | Online 12-02 18:00 | — |
| 51 | H5100-5E3D | unresolved sensor only | 0 | 0 | 6 | Offline 12-02 18:00 | — |
| 52 | H5110 / OD3F (export) | unresolved sensor only | 0 | 1,922 (2025-10-16–2026-09-15) | 1,924 | Offline 12-02 18:00 | — |
| 54 | H5100-1169 | unresolved legacy only | 0 | 20,702 (2024-11-11–2025-06-23) | 25,863 | Offline 12-02 18:00 | — |
| 177 | H5100 / 4B7E (export) | outside registry | 0 | 10,848 (2024-11-11–2025-03-08) | 0 | Offline 12-02 18:00 | — |
| 178 | H5100 / 2743 (export) | outside registry | 0 | 36,994 (2024-11-11–2025-12-03) | 0 | Offline 12-02 18:00 | — |
| 179 | H5100 / 6926 (export) | outside registry | 0 | 0 | 0 | Offline 12-02 18:00 | — |
| 181 | H5100 / 664F (export) | outside registry | 0 | 1,108 (2024-11-19–2025-03-13) | 0 | Offline 12-02 18:00 | — |
| 200 | H5110 / 4769 (export) | outside registry | 0 | 0 | 0 | Offline 12-02 18:00 | — |

Recent mapped coverage: 1,631 valid quarters, 17 sensor histories, 16 rooms.

6105: 24/24 reconstructed, 0/24 qualified comparisons, 0 hours strictly above 1°F absolute deviation.

6107: 24/24 reconstructed, 23/24 qualified comparisons, 13 hours strictly above 1°F absolute deviation.
