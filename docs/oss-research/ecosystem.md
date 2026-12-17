# Hệ sinh thái dữ liệu mở & công cụ cho LinguaFlow

**Khảo sát:** 2026-12-17 (Asia/Saigon) · **Repo:** LinguaFlow v0.35.1 (`c6265f8`) · **Phạm vi:** chỉ nghiên cứu, không sửa `src/`. File này là nguồn cho task-5 (`docs/oss-research/ecosystem.md`).

**Cách đọc số liệu:** số sao/commit/license lấy từ GitHub API ngày 2026-12-17, license đọc từ file LICENSE/NOTICE/README tại commit được pin. Số đo corpus tự chạy trên `public/catalog/appewa` (1.985 sách, 405.933 câu); script chỉ nằm ở thư mục tạm, không sửa repo. Chỗ chỉ đọc README/web sẽ ghi rõ độ tin cậy ở §6.

## 1. Tóm tắt (8 bullet)

- **Đòn bẩy lớn nhất nằm trong dữ liệu đã có, không phải model mới:** `Sentence.words` của catalog EWA chứa **lemma**, không phải surface form (`was→be`, `lived→live`, `said→say`: đã kiểm 8 câu mẫu ở nhiều sách). 4.119.434/4.368.166 token (94,31%) khớp được hint lemma; 403.869/405.933 câu (99,5%) có `words`. Nhờ đó độ phủ từ điển EWA theo lemma là **94,8%** (surface chỉ 83,9%), top-3.000 wordfreq **87,5%** (surface 85,5%) — không cần lemmatizer ngoài.
- **Nguồn tần suất tốt nhất: `rspeer/wordfreq`** (1.787 sao, Apache-2.0 cho code + **CC-BY-SA-4.0 cho dữ liệu**, dữ liệu đóng băng 2021 qua `SUNSET.md`). Zipf 0–8, `top_n_list`. Dùng lemma hint: top-5.000 phủ trung bình 91,72%/sách; **290/1.985 sách rơi vào dải i+1 95–98%** (top-3.000: 86 sách). Nên bundle top-50k Zipf tĩnh (~vài trăm KB) chứ không chạy Python lúc runtime.
- **Readability: `textstat/textstat`** (1.397 sao, MIT, còn active 2026-10-26). Chỉ cần port Flesch-Kincaid + Flesch Reading Ease + ASL (2 công thức, 1 file TS), đếm âm tiết bằng CMUdict lúc build. Đo trên 1.985 sách: FK trung bình A1 1,76 → A2 3,35 → B1 5,52 → B2 6,18; **Pearson(level, FK) = 0,707**, (level, ASL) = 0,742. Đủ tốt để xếp hạng tương đối, **không phải CEFR**.
- **CEFR: dùng nhãn EWA trước, CEFR-J chỉ là fallback.** Từ điển EWA đã có CEFR cho 10.524/17.159 mục (61,3%); word-packs chỉ có 818 từ. `openlanguageprofiles/olp-en-cefrj` (8.845 headword; điều khoản cho phép thương mại + cite; C1/C2 CC-BY-SA-4.0; **không có file LICENSE**) chỉ lấp được 1.083/6.635 từ thiếu, và khớp EWA đúng 43,9% / lệch ≤1 cấp 88,1% ⇒ không ghi đè.
- **Phoneme: `cmusphinx/cmudict`** (844 sao, license kiểu BSD của CMU, 3,62 MB, 126.052 headword / 135.166 biến thể). Phủ 14.196/17.159 từ EWA và 229/413 từ EWA đang thiếu IPA (hợp lại 16.975 = 98,9%). Là **ARPAbet, không phải IPA** — dùng cho đếm âm tiết và fallback; muốn IPA phải có bảng ARPAbet→IPA.
- **TTS/ASR offline chỉ thực tế qua native plugin:** `k2-fsa/sherpa-onnx` (16.680 sao, Apache-2.0, AAR Android 53,2 MB cho 4 ABI) có TTS/ASR/forced-aligner. Model: Piper int8 21,1 MB, Kokoro int8 103,2 MB, Whisper tiny.en 118,1 MB; `whisper.cpp` tiny 75 MiB + ~273 MB RAM. **APK release hiện đã 95,3 MB** (dist 87 MB) ⇒ chỉ P2, dạng gói tải riêng; TTS hệ thống + MP3 của EWA đã đủ cho đọc. Kokoro-js (ONNX q8 82–88 MB, transformers.js) mới là tiềm năng WebView, chưa có bằng chứng chạy mượt.
- **Không nên:** `google-10000-english` (LICENSE.md: LDC, không dùng thương mại), bundle wiktextract/kaikki (3,2 GB, CC-BY-SA-4.0), Piper GPL (`OHF-Voice/piper1-gpl`) hoặc Piper đã archive, `freeDictionaryAPI` (GPL-3.0, API nhờ quyên góp, last commit 2023), speechbrain/faster-whisper trong WebView (Python/PyTorch), Tatoeba (chỉ 23.285 cặp eng–vie so với 405.933 câu EWA, cần attribution).
- **Thứ tự làm:** P0 = asset Zipf offline + `wordCoverage` dùng hint lemma + precompute `book-stats` cho 1.985 sách + xếp từ mới theo Zipf + trang giấy phép; P1 = “sách vừa sức” i+1, readability, bổ sung CEFR-J, CMUdict fallback; P2 = offline TTS/ASR. **Repo mạnh nhất: wordfreq (tần suất), sherpa-onnx (tiếng nói trên thiết bị), textstat (readability); cộng thêm CMUdict.**

### Trả lời nhanh 6 câu hỏi trọng tâm

| Câu hỏi | Trả lời ngắn | Bằng chứng đo được |
|---|---|---|
| (1) Known-word coverage / readability với dữ liệu sẵn có? | Dùng **hint lemma** của `Sentence.words` + nhãn CEFR/sổ từ; baseline tần suất bằng wordfreq top-N. `coverage = Σ known(lemmaHint(t) ?? surface(t)) / N`. Readability: port FK/FRE từ textstat. | 94,31% token có lemma hint; coverage từ điển 83,9%→94,8%; FK r=0,707 với nhãn EWA |
| (2) i+1 / chọn sách vừa sức? | Dải **95–98% coverage**; xếp theo `abs(cov − 0,965)`, ưu tiên sách trong dải, hòa thì FK thấp hơn; giới hạn từ mới/1.000 token. | top-3.000: 86 sách trong dải; top-5.000: 290 sách trong dải (105 A1, 116 A2, 52 B1, 17 B2) |
| (3) Tần suất/CEFR nào bundle được? | **wordfreq** (data CC-BY-SA-4.0) và **FrequencyWords** (CC-BY-SA-4.0) được, kèm attribution + share-alike file dữ liệu. **CEFR-J** được (cite, thương mại); **CEFR của EWA** dùng sẵn. Không dùng google-10000, Oxford, bản NGSL không rõ phiên bản. | xem §2 và §5 |
| (4) Từ điển & phoneme bổ sung? | EWA đã mạnh (17.159 mục, 16.746 IPA, 43.931 ví dụ). **CMUdict** cho syllable + fallback ARPAbet; **wiktextract/kaikki** quá lớn để bundle; **freeDictionaryAPI** không nên. | 229/413 IPA thiếu được CMUdict phủ; hợp lại 98,9% |
| (5) TTS/ASR offline cho Capacitor Android/WebView? | Có, nhưng là **native plugin** (sherpa-onnx) + model tải riêng; không đưa vào APK nền. WebView WASM có demo chính thức nhưng chưa benchmark. | AAR 53,2 MB; Piper int8 21,1 MB; Kokoro int8 103,2 MB; Whisper tiny 75 MiB/273 MB RAM; APK 95,3 MB |
| (6) Cái không nên? | google-10000, wiktextract full, Piper GPL/archived, freeDictionaryAPI, speechbrain/faster-whisper on-device, Tatoeba thay EWA; chạy Python wordfreq lúc runtime; coi FK là CEFR; đếm coverage surface-only. | §5 |

## 2. Bảng so sánh repo (sao quan sát 2026-12-17)

### 2.1 Tần suất · CEFR · readability · từ điển

| Repo (link) | Sao | Ngôn ngữ | License (SPDX) | Commit gần nhất | Quy mô | Tương đồng | Đáng học / cảnh báo |
|---|---:|---|---|---|---|---|---|
| [rspeer/wordfreq](https://github.com/rspeer/wordfreq) | 1.787 | Python | Apache-2.0 (code) + CC-BY-SA-4.0 (data); API trả NOASSERTION | [912caf6 · 2025-01-04](https://github.com/rspeer/wordfreq/commit/912caf64b657478d1dff1138efdc078947d54bb1) | repo ~443 MiB; cài 57,5 MB mọi ngôn ngữ; data EN 1,62 MB nén | Cao | Zipf + top-N; nguồn đa corpus; **dữ liệu đóng băng 2021**; attribution bắt buộc |
| [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) | 1.615 | C# (data text) | MIT (code) + CC-BY-SA-4.0 (content) | [525f9b5 · 2022-02-07](https://github.com/hermitdave/FrequencyWords/commit/525f9b560de45753a5ea01069454e72e9aa541c6) | `en_50k.txt` 622.749 B; 50k dòng word+count; OpenSubtitles 2018 | Cao | Baseline đơn giản, nhẹ; hợp nếu không muốn wordfreq; cũng share-alike |
| [first20hours/google-10000-english](https://github.com/first20hours/google-10000-english) | 4.513 | — (text) | **NOASSERTION** — LICENSE.md: LDC, chỉ educational/personal/research | [d0736d4 · 2021-06-22](https://github.com/first20hours/google-10000-english/commit/d0736d492489198e4f9d650c7ab4143bc14c1e9e) | 10.000 từ; repo 310 KB | Trung bình | Không bundle; bài học: sao cao ≠ license rõ |
| [openlanguageprofiles/olp-en-cefrj](https://github.com/openlanguageprofiles/olp-en-cefrj) | 239 | — (CSV) | **Không có file LICENSE**; README: free research+commercial nếu cite; C1/C2 CC-BY-SA-4.0 | [d4e45b7 · 2020-03-25](https://github.com/openlanguageprofiles/olp-en-cefrj/commit/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f) | 9.935 dòng → 8.845 headword; CSV 233 KB + 46 KB | Cao | Nguồn CEFR mở tốt nhất; ít cập nhật; phải tự ghi attribution Tono Lab |
| [textstat/textstat](https://github.com/textstat/textstat) | 1.397 | Python | MIT | [5679e7c · 2026-10-26](https://github.com/textstat/textstat/commit/5679e7ccc0c2627bca1c0506eae1a7feb802a163) | repo ~1,5 MB; 20+ công thức; dùng cmudict + pyphen | Cao | Công thức rõ, test đầy đủ; chỉ cần port 2–3 công thức sang TS |
| [cmusphinx/cmudict](https://github.com/cmusphinx/cmudict) | 844 | Python | License CMU kiểu BSD (API: NOASSERTION) | [7479086 · 2025-10-24](https://github.com/cmusphinx/cmudict/commit/74790861f652b15e4ac49015a90074ad62a27690) | 3,62 MB; 126.052 base / 135.166 biến thể / 54 phoneme | Cao | Syllable count + fallback ARPAbet; không phải IPA |
| [tatuylonen/wiktextract](https://github.com/tatuylonen/wiktextract) | 1.315 | Python | MIT (code); dữ liệu Wiktionary CC-BY-SA-4.0 + GFDL | [859b685 · 2026-12-15](https://github.com/tatuylonen/wiktextract/commit/859b68591078534f3e7b198e80e770f53e023709) | repo ~20 MiB; kaikki English JSONL **3,2 GB** | Trung bình | Giàu nghĩa/phát âm; quá nặng để bundle; chỉ ETL offline |
| [meetDeveloper/freeDictionaryAPI](https://github.com/meetDeveloper/freeDictionaryAPI) | 3.639 | JavaScript | GPL-3.0 | [4f274a8 · 2023-01-01](https://github.com/meetDeveloper/freeDictionaryAPI/commit/4f274a853dd7a352aa2a349d1b92624ff18a36a8) | repo 2,5 MB; API từ xa | Thấp–trung bình | README than chi phí AWS; không SLA; không nên phụ thuộc |
| [simp-lee/cefr](https://github.com/simp-lee/cefr) | 0 | Go | MIT (code); data nhúng Oxford 5000/NGSL/AWL **không rõ quyền** | [788cabf · 2026-02-18](https://github.com/simp-lee/cefr/commit/788cabf6dfc72976b0c78d098ca55293c70e90a3) | vài trăm KB data; mới, 0 sao | Thấp (ý tưởng) | Đáng tham khảo trọng số vocab 50% + syntax 30% + readability 20%; **không copy data** |
| [Tatoeba/tatoeba2](https://github.com/Tatoeba/tatoeba2) | 908 | PHP | AGPL-3.0 (code); dữ liệu câu CC-BY-2.0-FR | [eab00e0 · 2026-12-17](https://github.com/Tatoeba/tatoeba2/commit/eab00e061608e214d95329352e4dc78255cdd063) | 23.285 cặp eng–vie; 33.328 câu vie (file 141 KB + 423 KB bz2) | Thấp–trung bình | Chất lượng người thật; quá ít so với 405.933 câu EWA; cần attribution |
| [pekoqq/ReadLoops](https://github.com/pekoqq/ReadLoops) | 2 | Python | MIT | [a0a239f · 2026-09-21](https://github.com/pekoqq/ReadLoops/commit/a0a239f1956059d395ff7001ed5d9fc22322797a) | repo nhỏ | Thấp (ý tưởng) | Ghi rõ: 95–98% coverage, 6–15 từ mới/bài; tham khảo công thức i+1, không phải chuẩn |

### 2.2 Tiếng nói (TTS / ASR / forced alignment)

| Repo (link) | Sao | Ngôn ngữ | License (SPDX) | Commit gần nhất | Quy mô | Tương đồng | Đáng học / cảnh báo |
|---|---:|---|---|---|---|---|---|
| [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) | 16.680 | C++ / Kotlin / JNI | Apache-2.0 | [d8a2715 · 2026-12-17](https://github.com/k2-fsa/sherpa-onnx/commit/d8a2715fa3caee34853981eba59081e05d67419b) | repo ~21 MiB; AAR Android 53,2 MB (4 ABI); model 21–118 MB | Cao | ASR + TTS + VAD + forced aligner, có AAR Android; **lựa chọn số 1 cho offline** |
| [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) | 56.191 | C/C++ | MIT | [c331e9c · 2026-12-11](https://github.com/ggml-org/whisper.cpp/commit/c331e9ca30b539cb5104150cabd654b6d6cd011c) | repo 57 MiB; model 75 MiB (tiny) → 2,9 GiB | Cao | ASR offline gọn, quantize; có `examples/whisper.android` |
| [SYSTRAN/faster-whisper](https://github.com/SYSTRAN/faster-whisper) | 27.561 | Python | MIT | [6cb639e · 2026-11-12](https://github.com/SYSTRAN/faster-whisper/commit/6cb639e70786aea42b9233006ae60eaf07190bdb) | repo 40 MiB; CTranslate2 | Trung bình | Chỉ server/Python; nhanh hơn whisper.cpp nhưng cần backend |
| [speechbrain/speechbrain](https://github.com/speechbrain/speechbrain) | 11.985 | Python | Apache-2.0 | [c672b66 · 2026-11-25](https://github.com/speechbrain/speechbrain/commit/c672b6607d195b1fd2bf6e66c4b1eb281798bc02) | repo 104 MiB; PyTorch | Thấp (WebView) | Nghiên cứu/đào tạo; không port WebView |
| [hexgrad/kokoro](https://github.com/hexgrad/kokoro) | 10.854 | Python + JS | Apache-2.0 | [dfb907a · 2025-08-06](https://github.com/hexgrad/kokoro/commit/dfb907a02bba8152ca444717ca5d78747ccb4bec) | 82M tham số; ONNX q8 82–88 MB, fp16 155,7 MB, fp32 310,5 MB; voice ~0,5 MB | Trung bình–cao | TTS chất lượng tốt; `kokoro-js` chạy WASM; nặng cho APK/WebView |
| [rhasspy/piper](https://github.com/rhasspy/piper) | 11.348 | C++ | MIT | [73c04d8 · 2025-08-26](https://github.com/rhasspy/piper/commit/73c04d81d5590ecc46e522de3601ce7fb29fc2be) | model int8 21–35 MB | Trung bình | **Đã archive**; đừng bám code cũ |
| [OHF-Voice/piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) | 6.652 | C++ | **GPL-3.0** | [d38c23a · 2026-12-15](https://github.com/OHF-Voice/piper1-gpl/commit/d38c23a6bfcd8f35341a01f44136883a622402bd) | repo 26 MiB | Trung bình | Bản kế nhiệm nhưng GPL ⇒ không nhúng vào APK đóng; dùng model Piper qua sherpa-onnx |

## 3. Phân tích sâu 5 dự án

### 3.1 rspeer/wordfreq — Zipf, top-N và bài học “đóng băng dữ liệu”

**Kiến trúc.** Thư viện Python; dữ liệu tần suất đóng gói dạng msgpack (không phải database). API chính: `iter_wordlist` → `top_n_list` (lọc số nhiều chữ số), `zipf_frequency`. `zipf_frequency` trả 0–8: `x` nghĩa là xuất hiện `10**x` lần/tỷ từ. Nguồn là tổng hợp nhiều corpus (Google Books, Wikipedia, OpenSubtitles, SUBTLEX, Leeds, ParaCrawl, Twitter/Reddit…) nên tốt hơn một bảng OpenSubtitles đơn lẻ. `SUNSET.md` nói rõ **dữ liệu là snapshot đến 2021 và sẽ không cập nhật** (lý do: dữ liệu web sau 2021 nhiễm LLM; Twitter/Reddit hết free API).

```python
# wordfreq/__init__.py#L310-L337 (rút gọn) — https://github.com/rspeer/wordfreq/blob/912caf64b657478d1dff1138efdc078947d54bb1/wordfreq/__init__.py#L310-L337
def zipf_frequency(word: str, lang: str, wordlist: str = "best", minimum: float = 0.0) -> float:
    ...  # "A word rates as x on the Zipf scale when it occurs 10**x times per billion words"
    freq = word_frequency(word, lang, wordlist, freq_min)
    return round(freq_to_zipf(freq), 2)
```

`top_n_list` (`#L338-L355`) duyệt `iter_wordlist(lang, wordlist)` và bỏ các token có dãy số; đó là lý do nó phù hợp làm baseline “biết top-N từ” mà không lẫn số. Tôi chạy thử: `zipf('the','en') = 7,73`; `zipf('serendipity','en') = 2,74`; `top_n_list('en', 50000)` trả 50.000 từ.

**Dữ liệu & license.** Code Apache-2.0; dữ liệu CC-BY-SA-4.0. `NOTICE.md` yêu cầu credit đúng tên **Robyn Speer**, cảnh báo dùng sai tên là vi phạm license; còn liệt kê nghĩa vụ attribution cho Google Books, SUBTLEX, OpenSubtitles. Vì là CC-BY-SA, nếu bundle bảng Zipf phái sinh thì **file dữ liệu phải giữ CC-BY-SA + attribution**; tách riêng khỏi mã nguồn ứng dụng. Cài toàn bộ 57,5 MB (mọi ngôn ngữ), nhưng riêng tiếng Anh chỉ 1,62 MB nén (`large_en` 1,49 MB + `small_en` 125 KB).

**Ưu/nhược so với LinguaFlow.** Ưu: một API, đa nguồn, có sẵn dạng top-N và Zipf, dễ precompute; xử lý cả biến thể bề mặt (`lived`, `children`). Nhược: đóng băng 2021 (không phản ánh từ mới; chấp nhận được cho giáo trình phổ thông), share-alike, không phải CEFR, Python (không dùng runtime). **Áp dụng:** build `word-stats.json.gz` (word, rank, zipf) cho top 50k và join vào 17.159 từ điển; dùng để xếp từ mới theo Zipf, làm baseline coverage, và là trục “tần suất” thay cho việc bịa thang CEFR.

### 3.2 textstat/textstat — công thức readability và cách đếm âm tiết

**Kiến trúc.** Mỗi công thức là một module nhỏ trong `textstat/backend/metrics/`; đếm từ/câu/âm tiết ở `backend/counts/`; `_text_standard.py` gom điểm nhiều công thức rồi chọn grade. Điểm đáng chú ý: `count_syllables` **ưu tiên CMUdict** (đếm phone có trọng âm) và chỉ fallback sang pyphen khi OOV. Có `set_lang` cho một số công thức, nhưng phần lớn là tiếng Anh — hợp với LinguaFlow.

```python
# textstat/backend/metrics/_flesch_kincaid_grade.py#L9-L39
def flesch_kincaid_grade(text: str, lang: str) -> float:
    sentence_length = words_per_sentence(text)
    syllables = syllables_per_word(text, lang)
    if sentence_length == 0 or syllables == 0:
        return 0.0
    return (0.39 * sentence_length) + (11.8 * syllables) - 15.59
```

```python
# textstat/backend/counts/_count_syllables.py#L25-L33
cmu_dict = get_cmudict(lang)
pyphen = get_pyphen(lang)
for word in list_words(text, lowercase=True):
    try:
        cmu_phones = cmu_dict[word][0]
        count += sum(1 for p in cmu_phones if p[-1].isdigit())
    except (TypeError, IndexError, KeyError):
        count += len(pyphen.positions(word)) + 1
```

**Ưu/nhược.** MIT, còn active (commit 2026-10-26 sửa hệ số Coleman-Liau), test theo từng công thức — tin cậy để làm oracle. Nhưng nó là Python package, công thức được hiệu chuẩn theo grade level của Mỹ, **không phải CEFR**. Khi áp lên 1.985 sách EWA (syllable từ CMUdict, OOV 1,2% dùng heuristic): FK trung bình A1 1,76 / A2 3,35 / B1 5,52 / B2 6,18; tương quan với nhãn level chỉ r = 0,707 (trong khi ASL r = 0,742, coverage top-3.000 r = −0,519). **Áp dụng:** port 3 hàm (`flesch_reading_ease`, `flesch_kincaid_grade`, ASL) sang `src/lib/readability.ts`; test bằng vài chuỗi mẫu so với textstat; tính sẵn lúc build; hiển thị “độ khó ước tính”, không bán là CEFR.

### 3.3 k2-fsa/sherpa-onnx — bộ runtime offline duy nhất có đủ Android + TTS + ASR + aligner

**Kiến trúc.** Core C++ trên ONNX Runtime, bindings Kotlin/JNI cho Android (`android/SherpaOnnxAar`, `android/SherpaOnnx2Pass`, các app mẫu). Hỗ trợ streaming/non-streaming ASR, TTS (VITS/Piper, Kokoro, Matcha, Pocket…), VAD, keyword spotting, forced alignment. Có cả bản WASM cho trình duyệt (README liệt kê demo Piper EN TTS và Whisper tiny.en VAD+ASR) — bằng chứng web path tồn tại, nhưng không phải benchmark WebView. `android/SherpaOnnxAar/README.md#L1-L20` chỉ cách build AAR từ release `sherpa-onnx-v2.0.4-android.tar.bz2` (53,2 MB, 4 ABI).

```kotlin
// android/.../com/k2fsa/sherpa/onnx/Tts.kt#L28-L37 — cấu hình Kokoro
data class OfflineTtsKokoroModelConfig(
    var model: String = "",
    var voices: String = "",
    var tokens: String = "",
    var dataDir: String = "",
    var lexicon: String = "",
    var lang: String = "",
    var lengthScale: Float = 1.0f,
)
```

`class OfflineTts` ở `Tts.kt#L149`, `fun generate` ở `#L173` → API Kotlin đơn giản: tạo config, `generate(text, sid, speed)` nhận PCM. **Forced alignment** (`android/SherpaOnnxForcedAlignment/README.md#L1-L30`) nhận file audio + transcript, trả start/end **từng từ**, chạy on-device, có app Kotlin mẫu; model English MFA `english-mfa-v3.1.0` 47,6 MB. Đây là hướng khả thi nhất nếu muốn “đọc theo câu, biết từ nào chậm/thiếu” mà không cần GOP.

**Kích thước đã kiểm từ release assets:** `vits-piper-en_US-amy-low-int8` 21,1 MB; `kokoro-int8-en-v0_19` 103,2 MB (fp32 319,6 MB); `sherpa-onnx-whisper-tiny.en` 118,1 MB; `streaming-zipformer-en` ~305–310 MB (quá lớn cho base APK). License repo Apache-2.0; **license của từng model là riêng** (phải audit model trước khi ship).

**Ưu/nhược so với LinguaFlow.** Ưu: cùng công nghệ ONNX, có sẵn JNI + Kotlin, phủ cả TTS/ASR/aligner, không cần server; app đã có tiền lệ plugin Java (`SpeechRecognizerPlugin.java`) nên thêm plugin là khả thi. Nhược: APK release đã 95,3 MB; cộng AAR + model dễ thành 150–250 MB; rủi ro RAM/cold start trên máy 4 GB; chưa có benchmark. **Khuyến nghị:** P2 spike, tải model riêng; giữ nguyên TTS hệ thống + MP3 streaming cho đến khi có số đo.

### 3.4 ggml-org/whisper.cpp — ASR offline nhỏ, nhưng không phải “chấm phát âm”

**Kiến trúc.** C/C++ trên ggml, không phụ thuộc Python; model ggml riêng, hỗ trợ integer quantization; có `examples/whisper.android`, `examples/whisper.android.java`, `examples/whisper.wasm`. README ghi hỗ trợ Android (`#L39`) và bảng bộ nhớ (`#L137-L145`):

| Model | Disk | RAM (README) |
|---|---|---|
| tiny | 75 MiB | ~273 MB |
| base | 142 MiB | ~388 MB |
| small | 466 MiB | ~852 MB |
| medium | 1,5 GiB | ~2,1 GB |
| large | 2,9 GiB | ~3,9 GB |

**Ưu/nhược.** MIT; cộng đồng rất lớn (56k sao); model nhỏ nhất 75 MiB — nếu chỉ so khớp từ (như `src/lib/stt.ts` hiện tại dùng LCS + edit distance) thì whisper tiny.en có thể làm fallback offline khi `SpeechRecognizer` của Google không có offline pack. Nhưng: RAM/CPU trên điện thoại chưa được benchmark ở đây; tiếng Anh có giọng người Việt dễ sai; **không cho điểm phoneme** — không được gọi là “chấm phát âm”. `faster-whisper` (27,6k sao, MIT) là lựa chọn server nếu sau này cần batch; không dùng trong WebView. **Áp dụng:** P2: thêm plugin native bọc whisper.cpp (hoặc sherpa-onnx whisper) chỉ để nhận dạng câu nói offline; so WER/thời gian với `SpeechRecognizer`; nếu thắng mới bàn. Muốn phát hiện lỗi phát âm thật cần GOP/wav2vec2 (SpeechBrain, Python) — ngoài phạm vi app nhẹ.

### 3.5 tatuylonen/wiktextract — nguồn từ điển giàu nhưng quá nặng để bundle

**Kiến trúc.** Parser Wiktionary (MediaWiki dump) bằng Python, mở rộng Lua module để lấy gloss, POS, inflection, translations, pronunciation (kể cả link audio), word forms, hypernym… (`README.md#L33-L45`). CLI `wiktwords` (`src/wiktextract/wiktwords.py#L87-L100`) nhận dump XML.bz2 → JSONL; có Docker image. README nói rõ chi phí: extract toàn bộ English Wiktionary cần nhiều giờ–nhiều ngày và ~10 GB RAM/core; load toàn bộ JSONL vào Python cần ~120 GB RAM (`#L99-L103`). Bản pre-extracted ở kaikki.org: English JSONL **3,2 GB**, dữ liệu trích từ dump 2026-10-01 (trang kaikki ghi extract 2026-10-30).

**License.** Code MIT; dữ liệu Wiktionary là CC-BY-SA-4.0 (dual GFDL) — phải attribution + share-alike. Ví dụ module pronunciation (`src/wiktextract/extractor/en/pronunciation.py#L1-L30`) cho thấy độ sâu: IPA, audio URL, hyphenation… nhưng để dùng thì phải cắt gọn và tuân thủ share-alike.

**Ưu/nhược so với LinguaFlow.** Ưu: nhiều nghĩa, etymology, phát âm, từ loại, dịch; có thể bù các mục thiếu của EWA. Nhược: 3,2 GB, ETL nặng, license share-alike lan sang dữ liệu phái sinh, chất lượng không đồng đều; EWA đã có 17.159 mục / 27.088 nghĩa / 43.931 cặp ví dụ + IPA cho 97,6%. Khoảng trống thật: 413 từ thiếu IPA (CMUdict lấp 229) và 6.635 từ thiếu nhãn CEFR (CEFR-J lấp 1.083) — wiktextract không giải quyết trực tiếp các khoảng trống này. **Khuyến nghị: bỏ; chỉ ETL offline nếu sau này cần định nghĩa sâu.**

## 4. Bảng đề xuất áp dụng

**P0** = làm ngay, không cần model/server mới; **P1** = sau P0, vẫn local-first; **P2** = spike cần benchmark; **Bỏ** = không làm. **S** ≤ 1 ngày, **M** 2–4 ngày, **L** ≥ 1 tuần.

| # | Ý tưởng | P | Công sức | Phụ thuộc | Rủi ro / license | File LinguaFlow liên quan | Tiêu chí chấp nhận |
|---|---|---|---|---|---|---|---|
| 1 | Asset **wordfreq offline**: top 50k (word, rank, zipf), join 17.159 từ điển | **P0** | S | Python wordfreq chỉ lúc build | CC-BY-SA-4.0; cần NOTICE + share-alike file dữ liệu; tách khỏi code | `scripts/` (script mới), `public/catalog/appewa/`, `src/lib/dictionary.ts` | 50k từ; ≤500 KB gz; test `the`=7,73, `serendipity`=2,74; 100% từ điển có zipf hoặc null; rebuild tất định |
| 2 | `wordCoverage.ts` — coverage dùng **hint lemma** + fallback surface | **P0** | M | asset #1 hoặc baseline top-N; `Sentence.words` | Không thêm license ngoài wordfreq | `src/lib/text.ts`, `src/features/reader/tokenizer.ts`, `src/lib/storage.ts`, `src/features/library/BookDetailView.tsx` | test `lived→live`, `was→be`; coverage=known/total; khớp script (sai <0,1%); hint thiếu → surface; 94,31% token có hint |
| 3 | **Precompute `book-stats`** cho 1.985 sách: tokens, types, cov2k/3k/5k, FK/FRE, ASL, audio | **P0** | S | script build; CMUdict build-time | CMU + wordfreq attribution | `scripts/appewa-export-full.mjs`, `src/lib/catalog.ts`, `src/features/library/{LibraryView,BookDetailView}.tsx` | 1.985 dòng; ≤500 KB gz; idempotent; khớp số đo; tự chạy khi catalog sync |
| 4 | **Xếp từ mới theo Zipf** + nhãn tần suất khi tra từ | **P0** | S | #1; `dictionary.ts` | CC-BY-SA attribution | `src/lib/dictionary.ts`, `src/features/reader/WordLookupSheet.tsx`, `src/features/dictionary/DictionaryView.tsx` | hiển thị Zipf/band; sort từ chưa biết giảm dần; 0 request mạng; fallback ẩn nếu thiếu |
| 5 | **Trang “Giấy phép dữ liệu”** + NOTICE offline | **P0** | S | #1, #8, #9 | CC-BY-SA-4.0 wordfreq; CEFR-J terms; CMU notice | `src/features/settings/`, `docs/oss-research/` | credit đúng “Robyn Speer”; link license; xem được offline; text CC-BY-SA kèm |
| 6 | **“Sách vừa sức” (i+1)** + badge coverage | **P1** | M | #1–#3 + trạng thái sổ từ | Không license mới | `src/features/library/LibraryView.tsx`, `BookDetailView.tsx`, `src/lib/readingStats.ts` (hoặc module mới) | dải 95–98%, sort `abs(cov−0,965)`; baseline top-3.000 → 86 sách (tái lập được); người mới có fallback; không gọi “CEFR” |
| 7 | **Readability** FK/FRE/ASL thuần TS | **P1** | M | CMUdict/build; #3 | MIT textstat (công thức); attribution lịch sự | `src/lib/readability.ts` (mới), `BookDetailView.tsx` | 3 chuỗi test khớp textstat ±0,01; không cần Python runtime; ghi rõ r=0,71; chỉ hiện “độ khó ước tính” |
| 8 | Bổ sung **CEFR thiếu** từ CEFR-J, không ghi đè EWA | **P1** | M | CEFR-J CSV (build-time) | CEFR-J: thương mại+cite; C1/C2 CC-BY-SA-4.0; **không có LICENSE** | script build, `src/lib/dictionary.ts`, `DictionaryView.tsx`, `WordLookupSheet.tsx` | chỉ điền 1.083/6.635; giữ nhãn EWA; ghi `source`; báo cáo 43,9%/88,1%; 5.552 còn lại dùng Zipf |
| 9 | **CMUdict fallback**: IPA/ARPAbet + syllable | **P1** | S | build-time; #7 | CMU BSD-style; attribution | script build, `src/lib/readability.ts`, dictionary data | 229/413 IPA thiếu được điền; **không đổi IPA cũ**; kèm license; combined 98,9% |
| 10 | Thêm `lemma` vào `SavedWord` + alias surface↔lemma | **P1** | M | #2; sync | đổi schema localStorage/Supabase | `src/types/models.ts`, `src/lib/text.ts`, `storage.ts`, `syncMerge.ts`, `ReaderView.tsx` | dữ liệu cũ vẫn đọc; lưu `lived` phủ `live`; sync round-trip; thiếu lemma → fallback surface |
| 11 | **Audio-load WPM** từ `audioStart`/`audioEnd` (97% câu có) | **P2** | S | 393.821 câu có timing | Không mới | `src/features/reader/` (luyện nghe), `BookDetailView` | WPM = số từ / (audioEnd−audioStart); chỉ báo tốc độ nghe; không chặn luồng |
| 12 | **Spike TTS offline**: sherpa-onnx + Piper int8 21 MB (hoặc Kokoro int8 103 MB) | **P2** | L | AAR 53,2 MB; native plugin; device test | Apache-2.0; license model riêng; APK 95,3 MB | `android/app/src/main/java/...`, `src/lib/tts.ts` | base APK không tăng; voice pack tải riêng; cold start <2 s; RTF <1; fallback system TTS |
| 13 | **Spike ASR / forced alignment** offline | **P2** | L | whisper tiny 75 MiB/273 MB RAM; sherpa tiny 118 MB; FA 48,5 MB | MIT/Apache; model licenses; máy yếu | `android/app/src/main/java/.../SpeechRecognizerPlugin.java`, `src/lib/stt.ts`, `useListeningPractice.ts` | WER/latency trên 20 câu; chỉ “read-along”, **không gọi chấm phát âm**; không vào base APK |
| 14 | **Tatoeba** làm câu ví dụ | Bỏ (P2 nếu cần) | M | 23.285 cặp eng–vie | CC-BY-2.0-FR; attribution từng câu; code AGPL | không có chỗ cần | không có lợi thế so với 405.933 câu EWA |
| 15 | **Kaikki/wiktextract** ETL | Bỏ | L | 3,2 GB JSONL; CC-BY-SA-4.0/GFDL | share-alike; ~120 GB RAM load | — | chỉ xét nếu cần định nghĩa sâu; 17k từ EWA đã đủ |

**Công thức đề xuất (đã kiểm bằng số đo).**

```text
known(t) = savedLemma.has(lemma(t)) or userKnown.has(lemma(t))
           or (cefr(lemma(t)) != null and cefrRank(cefr(lemma(t))) <= cefrRank(userLevel))
           or lemma(t) in baselineTopN(userLevel)

coverage(B) = sum over tokens t in B of known(t) / totalTokens(B)
i+1 band    = 95% <= coverage <= 98%
rank(B)     = inBand first, then |coverage − 0,965| asc, then FK asc, then tokens asc

baselineTopN(userLevel) khởi đầu: A1→3.000, A2→5.000, B1→5.000, B2→10.000 (hiệu chỉnh lại bằng dữ liệu thật).
```

Với người mới chưa có sổ từ, dùng baseline tần suất; khi đã có từ đã lưu/đánh dấu biết thì thay `baselineTopN` bằng tập known của người đó. Dải 95–98% lấy theo ngưỡng phổ biến của comprehensible input (Hu & Nation 2000; Nation 2006; Laufer & Ravenhorst-Kalovski 2010); ReadLoops ghi rõ 95–98% + 6–15 từ mới/bài. Với sách EWA (trung vị 1.602 token), đo được: sách trong dải top-5.000 có **trung vị 23 từ mới (lemma) / sách, ~19 từ mới / 1.000 token** (p10–p90 12–31) ⇒ có thể đặt trần mềm ~30 từ mới/1.000 token. Với top-3.000: trung vị 20 từ / sách, 23,8/1.000.

**Vì sao dùng lemma hint thay vì tự lemmatize:** `Sentence.words` đã cho lemma (kiểm mẫu: `was→be`, `lived→live`, `said→say`, `children→children`). So sánh trên toàn corpus: coverage theo **surface** top-3.000 = 85,53% (micro) so với **lemma** 87,50%; độ phủ từ điển EWA 83,89% → **94,75%**; 574/809 từ top-3.000 thiếu trong từ điển là biến thể của một headword. Nếu chỉ đếm surface sẽ **đánh giá thấp** độ hiểu của người học. Hint nhiều từ (phrasal/idiom, 136.368 token = 3,1%) bị bỏ qua khi đo; 5,7% token còn lại không có hint → dùng surface.

## 5. Cái KHÔNG nên copy (vì sao)

- **`google-10000-english`** — `LICENSE.md` nói dữ liệu dẫn xuất từ Google Web Trillion Word Corpus/LDC, chỉ educational/personal/research; chính tác giả “do not recommend commercial purposes”; repo 2021, không bảo trì. Sao 4.513 không thay được giấy phép.
- **Oxford 3000/5000, Cambridge English Vocabulary Profile, Pearson GSE** — tài sản độc quyền, không có license mở để bundle. Tránh cả việc copy `oxford5000.csv`/`ngsl.csv`/`awl.csv` từ `simp-lee/cefr`: MIT của repo chỉ phủ code, dữ liệu nhúng không rõ quyền.
- **NGSL** — trang chính thức nói “All lists are released under Creative Commons and may be used commercially” nhưng tôi không thấy nêu phiên bản CC tại chỗ; nhiều bản nhúng lại thiếu license. Nếu cần, tải từ trang chính thức và xác nhận CC cụ thể; **CEFR-J có điều khoản rõ hơn** (miễn phí thương mại + cite).
- **Wiktextract/kaikki bundle** — 3,2 GB English JSONL, extract từ Wiktionary (CC-BY-SA-4.0 + GFDL): vừa nặng vừa share-alike; load toàn bộ cần ~120 GB RAM. Nếu bao giờ dùng, chỉ ETL offline ra bản rút gọn, ghi attribution và giữ share-alike.
- **`OHF-Voice/piper1-gpl` (GPL-3.0)** — nhúng vào APK đóng là vấn đề license; `rhasspy/piper` (MIT) thì **đã archive**. Nếu muốn model Piper, dùng qua sherpa-onnx (Apache-2.0) và kiểm license của từng voice/model.
- **`freeDictionaryAPI`** — GPL-3.0, server cộng đồng dựa vào quyên góp (README nói chi phí AWS tăng), commit cuối 2023; gọi API từ app không nhiễm GPL nhưng không có SLA/không nên là nguồn chính; EWA offline đã đủ 17k từ.
- **Tatoeba thay thế EWA** — chỉ 23.285 cặp eng–vie so với 405.933 câu EWA; dữ liệu CC-BY-2.0-FR cần attribution; repo code AGPL-3.0. Không copy code; nếu dùng câu thì link tới sentence/tác giả. Giá trị: câu người thật ngắn, hợp ví dụ bổ sung — không phải động cơ chính.
- **speechbrain / wav2vec2 / faster-whisper chạy trong WebView** — Python/PyTorch/CTranslate2, cần server hoặc GPU; trái ưu tiên “không thêm server”. Nếu muốn chấm phát âm thật (GOP) thì phải chấp nhận backend/đào tạo — ngoài phạm vi vòng này.
- **Kokoro-js thẳng vào WebView/APK** — q8 ONNX 82–88 MB + phonemizer/transformers.js; chưa có bằng chứng về RAM/cold start trong Android WebView. Không đưa vào base APK; chỉ thử như voice pack P2 nếu system TTS chưa đủ.
- **Chạy wordfreq/Textstat bằng Python lúc runtime; thêm backend cho tần suất/readability** — không cần: precompute lúc build, artifact nhỏ; giữ local-first/static-catalog.
- **Coi Flesch-Kincaid là CEFR; hoặc dùng surface-only coverage; hoặc tin `infographic.wordsCount`** — FK chỉ tương quan r=0,707 với nhãn EWA; surface-only bỏ sót 11 điểm phần trăm coverage từ điển (83,9% vs 94,8%); `infographic.wordsCount` quan sát thấy vô lý (sách 94 câu ghi “30”) ⇒ tự đếm token. Dùng coverage + FK + độ dài như tín hiệu **tương đối**, không nhãn tuyệt đối.

## 6. Nguồn đã đọc + độ tin cậy

| Nhóm nguồn | Đã đọc / kiểm | Độ tin cậy |
|---|---|---|
| GitHub API (2026-12-17) | 18 repo: stars, license API, pushed_at, commit SHA, release asset sizes; HF API cho ONNX | **Cao** (snapshot; sẽ đổi theo thời gian) |
| License/NOTICE tại commit pin | wordfreq LICENSE.txt + NOTICE.md + SUNSET.md; cmudict LICENSE; wiktextract LICENSE; google-10000 LICENSE.md; FrequencyWords LICENSE + README; cmudict README; sherpa-onnx LICENSE qua API; whisper MIT qua API; kokoro README/LICENSE | **Cao** — trừ khi ghi “README/website” |
| Source code đọc thật | wordfreq `wordfreq/__init__.py`; textstat `_flesch_kincaid_grade.py`, `_count_syllables.py`, `_text_standard.py`; sherpa `Tts.kt`, AAR/FA README; whisper README; wiktwords.py, pronunciation.py; simp-lee/cefr level.go + data listing; wiktextract README | **Cao** cho các file này; không đọc sâu `faster-whisper`, `speechbrain`, `freeDictionaryAPI` (chỉ metadata/README → **trung bình**) |
| Website/README ngoài repo | NGSL: newgeneralservicelist.com/word-lists + ngslenglish.com/licensing-terms (chỉ web, không repo); Tatoeba downloads page (license + file counts); Wiktionary:Copyrights; kaikki English index (3,2 GB, dump 2026-10-01); HF file sizes; ReadLoops README; Wiktionary README | **Trung bình–cao** (dữ liệu web có thể đổi; đã ghi ngày) |
| Tự đo trên repo | 1.985 sách, 405.933 câu, 4.368.166 token, dictionary, CEFR-J, cmudict, wordfreq/FrequencyWords | **Trung bình–cao** — tái lập được, nhưng phụ thuộc regex tokenizer và giả định “known = top-N” (mô phỏng, không phải người học thật) |
| Chỉ đọc README | `faster-whisper`, `speechbrain`, `freeDictionaryAPI`, `Tatoeba/tatoeba2` (không đọc code PHP), `LuteOrg/lute-v3` (chỉ metadata) | **Thấp hơn** — không dùng các repo này làm nền tảng đề xuất; chúng chỉ để tham khảo |

**Cách tôi đo (để tái lập):** đọc `public/catalog/appewa/index.json` (1.985 sách), 1.985 file `books/*.json.gz`, 26 file `dictionary/*.json.gz`; tokenize `[A-Za-z]+(?:['’-][A-Za-z]+)*`; map token→hint lemma nếu `textStart` trùng và hint đơn từ; tính coverage top-N bằng `wordfreq.top_n_list('en', 50000)` (cài tạm 2026-12-17); syllable bằng `cmudict.dict` (OOV 1,2% → heuristic vowel groups); FK/FRE theo công thức textstat; CEFR-J từ 2 CSV. Không ghi gì vào repo ngoài file này.

## Phụ lục A — Số đo tự chạy (2026-12-17, v0.35.1)

| Hạng mục | Kết quả |
|---|---|
| Sách | 1.985: **A1 438 · A2 487 · B1 585 · B2 475** (không có C1); 405.933 câu; form: dictor 1.681, article 233, topic 71 |
| Token | 4.368.166; 42.143 type; trung vị 1.602 token/sách (p25 786, p75 3.122, p90 4.953); TTR trung bình 0,327 |
| Lemma hints | 403.869/405.933 câu có `words` (99,5%); 4.119.434/4.368.166 token khớp hint (94,31%); 29.765 lemma type; 136.368 token thuộc hint nhiều từ (bỏ qua) |
| Audio | 393.821 câu có cả `audioStart`/`audioEnd` (97,0%) |
| Từ điển EWA | 17.159 mục; IPA 16.746 (97,6%); có CEFR 10.524 (61,3%); 27.088 meaning; 18.893 meaning có CEFR; 17.358 definition; 43.931 cặp ví dụ; 26 file a–z |
| CEFR trong từ điển | A1 868 · A2 1.529 · B1 3.087 · B2 5.451 · C1 1.975 · C2 742 (một từ có thể nhiều nhãn) |
| Word packs (CEFR) | A1 169 · A2 129 · B1 400 · B2 120 = **818 từ**; trùng từ điển 155/126/378/84 |
| CEFR-J | 8.845 headword (7.799 + 2.136 dòng); 7.089 có trong từ điển EWA; điền được **1.083/6.635** từ thiếu nhãn; còn 5.552; khớp EWA: 2.639/6.006 trùng cấp (43,9%), 88,1% lệch ≤1 cấp |
| CMUdict | 126.052 base / 135.166 biến thể / 54 phoneme / 3,62 MB; nằm trong EWA 14.196; phủ 229/413 từ thiếu IPA; hợp lại **16.975/17.159 = 98,9%** |
| Zipf theo nhãn CEFR EWA (median) | A1 5,07 · A2 4,77 · B1 4,52 · B2 4,09 · C1 3,42 · C2 3,44 · không nhãn 3,08 · toàn bộ 3,63 |
| Readability | FK trung bình A1 **1,76** · A2 **3,35** · B1 **5,52** · B2 **6,18**; Pearson(level, FK) **0,707**, (level, ASL) **0,742**, (level, FRE) −0,611; (level, cov3k) −0,519; (cov3k, FK) −0,591; CMU OOV 1,2% |
| Dải FK p10–p90 toàn bộ | 1,54 – 7,46; ASL trung bình 10,65; ASW trung bình 1,335 |

**Coverage theo tập “known” (wordfreq top-N, 2026-12-17).** Surface = token gốc; Lemma = dùng hint lemma. Macro = trung bình theo sách; micro = gộp toàn corpus.

| Tập known | Surface micro | Lemma micro | Lemma trung bình/sách | Sách ≥95% | Sách 95–98% (i+1) | Sách ≥98% |
|---|---:|---:|---:|---:|---:|---:|
| top-2.000 | 81,67% | 84,08% | 84,86% | 18 | 16 | 2 |
| top-3.000 | 85,53% | 87,50% | 88,37% | 101 | **86** | 15 |
| top-5.000 | 89,50% | 91,08% | 91,72% | 342 | **290** | 52 |
| top-10.000 | 93,78% | 94,71% | 95,15% | 1.088 | **823** | 265 |

**Theo nhãn EWA (lemma hint, top-5.000 known):** A1 105 sách trong dải / 142 ≥95% · A2 116/127 · B1 52/52 · B2 17/21. Với top-3.000: A1 47/59 · A2 32/33 · B1 1/1 · B2 6/8. Sách trong dải top-5.000: trung vị 23 từ mới (lemma)/sách, ~19/1.000 token; top-3.000: 20 từ/sách, 23,8/1.000.

**FrequencyWords 2018 (surface, macro):** top-1k 76,31% · 2k 83,61% · 3k 87,00% · 5k 90,66% · 10k 94,21% — gần wordfreq (75,24/82,39/86,37/90,25/94,31) nhưng ít nguồn hơn. Độ phủ bằng chính từ điển EWA (surface) 83,79% macro/83,89% micro; lemma 94,75% micro.

**Cảnh báo phương pháp:** (a) “known = top-N” là mô phỏng, không phải trình độ người học; (b) tokenizer của report gần giống `tokenizeSentence` nhưng không xử lý chữ có dấu; (c) hint nhiều từ + token không hint dùng surface; (d) nhãn CEFR EWA và FK đều có nhiễu; (e) catalog sync hằng ngày nên số có thể lệch sau 2026-12-17.

## Phụ lục B — Link pin theo commit (cho người review)

- wordfreq: [zipf_frequency](https://github.com/rspeer/wordfreq/blob/912caf64b657478d1dff1138efdc078947d54bb1/wordfreq/__init__.py#L310-L337) · [top_n_list](https://github.com/rspeer/wordfreq/blob/912caf64b657478d1dff1138efdc078947d54bb1/wordfreq/__init__.py#L338-L355) · [NOTICE](https://github.com/rspeer/wordfreq/blob/912caf64b657478d1dff1138efdc078947d54bb1/NOTICE.md) · [SUNSET](https://github.com/rspeer/wordfreq/blob/912caf64b657478d1dff1138efdc078947d54bb1/SUNSET.md) · [LICENSE](https://github.com/rspeer/wordfreq/blob/912caf64b657478d1dff1138efdc078947d54bb1/LICENSE.txt)
- textstat: [FK](https://github.com/textstat/textstat/blob/5679e7ccc0c2627bca1c0506eae1a7feb802a163/textstat/backend/metrics/_flesch_kincaid_grade.py#L9-L39) · [syllables](https://github.com/textstat/textstat/blob/5679e7ccc0c2627bca1c0506eae1a7feb802a163/textstat/backend/counts/_count_syllables.py#L10-L34) · [text_standard](https://github.com/textstat/textstat/blob/5679e7ccc0c2627bca1c0506eae1a7feb802a163/textstat/backend/metrics/_text_standard.py#L18-L108)
- sherpa-onnx: [Tts.kt Kokoro config](https://github.com/k2-fsa/sherpa-onnx/blob/d8a2715fa3caee34853981eba59081e05d67419b/android/SherpaOnnxAar/sherpa_onnx/src/main/java/com/k2fsa/sherpa/onnx/Tts.kt#L28-L37) · [OfflineTts class](https://github.com/k2-fsa/sherpa-onnx/blob/d8a2715fa3caee34853981eba59081e05d67419b/android/SherpaOnnxAar/sherpa_onnx/src/main/java/com/k2fsa/sherpa/onnx/Tts.kt#L149-L210) · [AAR README](https://github.com/k2-fsa/sherpa-onnx/blob/d8a2715fa3caee34853981eba59081e05d67419b/android/SherpaOnnxAar/README.md#L1-L20) · [ForcedAlignment README](https://github.com/k2-fsa/sherpa-onnx/blob/d8a2715fa3caee34853981eba59081e05d67419b/android/SherpaOnnxForcedAlignment/README.md#L1-L30) · [README WASM demos](https://github.com/k2-fsa/sherpa-onnx/blob/d8a2715fa3caee34853981eba59081e05d67419b/README.md#L167-L184)
- whisper.cpp: [README model table](https://github.com/ggml-org/whisper.cpp/blob/c331e9ca30b539cb5104150cabd654b6d6cd011c/README.md#L137-L145) · [examples/whisper.android](https://github.com/ggml-org/whisper.cpp/tree/c331e9ca30b539cb5104150cabd654b6d6cd011c/examples/whisper.android)
- wiktextract: [README](https://github.com/tatuylonen/wiktextract/blob/859b68591078534f3e7b198e80e770f53e023709/README.md#L892-L900) · [wiktwords.py](https://github.com/tatuylonen/wiktextract/blob/859b68591078534f3e7b198e80e770f53e023709/src/wiktextract/wiktwords.py#L87-L100) · [pronunciation.py](https://github.com/tatuylonen/wiktextract/blob/859b68591078534f3e7b198e80e770f53e023709/src/wiktextract/extractor/en/pronunciation.py#L1-L30)
- cmudict: [LICENSE](https://github.com/cmusphinx/cmudict/blob/74790861f652b15e4ac49015a90074ad62a27690/LICENSE#L1-L20) · CEFR-J: [README terms](https://github.com/openlanguageprofiles/olp-en-cefrj/blob/d4e45b75b38f27b30dfc5c44d8c571aec7e7092f/README.md) · ReadLoops: [README](https://github.com/pekoqq/ReadLoops/blob/a0a239f1956059d395ff7001ed5d9fc22322797a/README.md)
