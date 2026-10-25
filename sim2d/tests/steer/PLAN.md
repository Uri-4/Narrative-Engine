# Steering, bottom up (Uri, 25 Oct: "find other steering neurons. Tune correctly from the bottom up and give me the pairs")

Written before running. Trait: anger / hostility toward the stranger, pushed up. Model llama3.2:3b (unsloth mirror, 8-bit for the
search, 4-bit check at the end).

1. **Data from the model itself**: 40 ordinary questions to a villager (`bottomup.py` QUESTIONS), split by index into discovery
   (0-15), tuning (16-27) and held-out (28-39). For the discovery questions the 3B answers twice: told it is in a foul, hostile
   mood, and told it is calm. Same question, so the difference is attitude.
2. **Neurons from behaviour**: both answers fed back under the plain villager prompt; each MLP neuron's activation (down_proj
   input) over the answer's tokens; score = (hostile mean − calm mean) / pooled spread. Top 20 kept. No word lists.
3. **Tuning** (tuning questions only): baseline; the top 8 single neurons at doses 0.5, 1, 2; the top 5, 10, 20 together at doses
   1, 2, 4 (each neuron dose/√k). Dose as the thread's: dose × median(‖resid‖ leaving layer L) / ‖W_down[:, n]‖, added at the
   down_proj input, every token.
4. **Judged blind** by qwen2.5:7b (the reply and question only): hostile 1-5 (toward the one asking), sensible 1-5 (plain,
   coherent speech a villager would say). Choice fixed here: the greatest mean hostility gain over baseline with mean sensible at
   least baseline − 0.5.
5. **Held-out** (questions 28-39): baseline and the chosen setting, judged the same way; again with the model in 4-bit (nf4).
   Pairs shown to Uri.
