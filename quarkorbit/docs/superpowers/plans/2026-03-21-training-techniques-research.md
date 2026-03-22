# Training Pipeline Research — 2026-03-21

## Part A: karpathy/autoresearch Analysis

**Verdict: NOT suitable for our dataset pipeline. Different purpose entirely.**

### What it does
- An **autonomous AI research agent** that iterates on LLM training code (architecture, hyperparams, optimizer) on a single GPU
- Agent edits `train.py`, trains for 5 minutes, checks val_bpb, keeps or discards changes, repeats overnight
- Uses `climbmix-400b-shuffle` dataset from HuggingFace (general web text, not papers)
- 3 files: `prepare.py` (data prep/tokenizer), `train.py` (GPT model + training loop), `program.md` (agent instructions)
- NVIDIA GPU only (H100), uses Muon + AdamW optimizer, Flash Attention 3
- It's about **automated architecture/hyperparameter search**, not paper discovery

### Why NOT to integrate
1. **No paper discovery** — it downloads pre-existing training shards, doesn't crawl/discover papers
2. **No reading/summarization** — purely a training loop optimizer
3. **Wrong scale** — trains tiny GPT models in 5-min budgets for benchmarking
4. **No relevance to 500-papers-per-field** — we need arXiv/Semantic Scholar/OpenAlex crawlers instead

### What IS useful from it
- The **autonomous experiment loop** pattern (modify → train → evaluate → keep/discard) could inspire our hyperparameter search
- Muon optimizer implementation worth studying for our fine-tuning

---

## Part B: Latest LLM Fine-Tuning Techniques (2025-2026)

### 1. ORPO (Odds Ratio Preference Optimization)
- **Paper**: arXiv:2403.07691 (Hong et al., 2024)
- **Key insight**: Combines SFT + preference alignment in ONE phase (monolithic). No reference model needed
- **How**: Adds an odds ratio penalty to the SFT loss — penalizes disfavored responses during supervised training
- **Results**: Phi-2 (2.7B) and Mistral (7B) trained with ORPO on UltraFeedback alone beat 13B+ models
- **Recommendation**: **HIGH PRIORITY** — eliminates the SFT→DPO two-stage pipeline, saves compute. Perfect for our resource-constrained setup

### 2. GRPO (Group Relative Policy Optimization)
- **Paper**: arXiv:2402.03300 (DeepSeekMath, 2024), used heavily in DeepSeek-R1 (arXiv:2501.12948, 2025)
- **Key insight**: PPO variant that computes advantages relative to a group of sampled outputs rather than a learned value function
- **How**: Sample multiple responses per prompt, rank within group, use relative scores as rewards
- **Results**: DeepSeekMath 7B hit 51.7% on MATH benchmark; DeepSeek-R1 achieved emergent reasoning patterns
- **Recommendation**: **HIGH PRIORITY for science reasoning** — ideal for math-heavy astrophysics tasks. Eliminates need for a separate reward model

### 3. SimPO (Simple Preference Optimization)
- **Paper**: arXiv:2405.14734 (Meng et al., NeurIPS 2024)
- **Key insight**: Uses average log probability of sequence as implicit reward (no reference model)
- **How**: Length-normalized reward + target margin in Bradley-Terry objective
- **Results**: Outperforms DPO by 6.4pts on AlpacaEval 2, 7.5pts on Arena-Hard
- **Recommendation**: **MEDIUM PRIORITY** — good alternative to ORPO if we need preference optimization. More compute-efficient than DPO

### 4. DeepSeek-R1 Distillation Pipeline
- **Paper**: arXiv:2501.12948 (DeepSeek-AI, Jan 2025)
- **Key insight**: Pure RL (GRPO) produces emergent reasoning (self-reflection, verification, strategy adaptation) in large models. These patterns can be distilled to smaller models
- **Pipeline**: Large model RL → generate reasoning traces → distill to small models via SFT on traces
- **Recommendation**: **HIGH PRIORITY** — distill from GPT-4o/Claude reasoning traces into our 7B-14B science model

### 5. Rejection Sampling for Math/Science
- Used in DeepSeekMath and R1 pipelines
- Generate N solutions per problem, keep only correct ones (verified by answer checking)
- **Recommendation**: **HIGH PRIORITY** — for astrophysics calculation datasets, generate many solutions, filter by correctness

### 6. Self-Play Training for Reasoning
- Model generates its own training data through iterative reasoning attempts
- DeepSeek-R1 showed emergent "aha moments" and self-correction through pure RL self-play
- **Recommendation**: **MEDIUM PRIORITY** — implement after base fine-tuning is solid

### 7. Data Mixing Strategy (Recommended Ratios)
Based on DeepSeekMath and R1 findings:
- **40% domain-specific** (astrophysics papers, calculations, Q&A)
- **25% general instruction following** (OpenOrca, UltraFeedback)
- **20% math/reasoning** (GSM8K, MATH, competition problems adapted to physics)
- **10% code** (Python scientific computing, astropy examples)
- **5% safety/alignment** data

### 8. MLX-lm Training Capabilities (Current State)
- **Supports**: LoRA, QLoRA, DoRA, full fine-tuning
- **Model families**: Mistral, Llama, Phi2, Mixtral, Qwen2, Gemma, OLMo, MiniCPM, InternLM2
- **Data formats**: chat, completions, text, tools
- **Does NOT support**: DPO, ORPO, SimPO, GRPO, or any preference optimization natively
- **Limitation**: SFT-only on Apple Silicon. For preference optimization, must use PyTorch + TRL/OpenRLHF on GPU
- **Recommendation**: Use MLX-lm for SFT/LoRA prototyping on Mac, but preference optimization must run on NVIDIA GPUs (cloud)

### 9. Synthetic Data Generation Best Practices (2025-2026)
- **Distillation from frontier models**: Use GPT-4o/Claude to generate high-quality Q&A pairs from papers
- **Verification loops**: Generate → Verify (automated checks or model-as-judge) → Filter
- **Diversity sampling**: Temperature variation, prompt perturbation to avoid mode collapse
- **Constitutional AI style**: Generate, critique, revise cycle for alignment data
- **Scale**: 10-50x more synthetic than human-curated is the current norm

### 10. Curriculum Learning for Science LLMs
- **Stage 1**: General pretraining continued on scientific text
- **Stage 2**: Domain-specific SFT (astrophysics Q&A, paper summaries)
- **Stage 3**: Reasoning enhancement via GRPO on verifiable science problems
- **Stage 4**: Preference alignment via ORPO/SimPO on human-ranked outputs

---

## Part C: Implementation Recommendations

### Immediate Actions (Week 1-2)
1. **Use ORPO** instead of separate SFT→DPO pipeline — saves 50% training time
2. **Set up distillation pipeline**: GPT-4o generates reasoning traces for astrophysics problems → SFT on traces
3. **Rejection sampling**: For any math/calculation data, generate 16 solutions per problem, keep correct ones

### Medium-Term (Week 3-4)
4. **Implement GRPO** for science reasoning tasks with verifiable answers
5. **Build synthetic data pipeline**: Paper → Extract key claims → Generate Q&A → Verify → Filter
6. **Curriculum training**: pretrain → domain SFT → GRPO reasoning → ORPO alignment

### Tooling
- **SFT/LoRA prototyping**: MLX-lm on Mac (fast iteration)
- **Preference optimization**: TRL library + NVIDIA GPU (cloud) for ORPO/GRPO
- **Data generation**: OpenRouter API (GPT-4o/Claude) for synthetic data
- **Paper collection**: OpenAlex + Semantic Scholar APIs (NOT autoresearch)
