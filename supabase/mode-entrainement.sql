-- ÉcoQuiz · Mode entraînement
-- À coller une seule fois dans Supabase : SQL Editor > New query > Run.
-- Effet : ajoute un réglage « Entraînement / Évaluation » à chaque quiz
-- et une fonction qui renvoie la correction à l'élève APRÈS sa participation,
-- uniquement si le professeur a activé le mode entraînement pour ce quiz.
-- Les quiz existants restent en mode Évaluation (aucun changement pour eux).

alter table public.ecoquiz_quizzes
  add column if not exists training_mode boolean not null default false;

create or replace function public.ecoquiz_student_correction(
  p_join_code text,
  p_learner_code text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quiz    public.ecoquiz_quizzes%rowtype;
  v_learner public.ecoquiz_learners%rowtype;
  v_attempt public.ecoquiz_attempts%rowtype;
begin
  select * into v_quiz
  from public.ecoquiz_quizzes
  where upper(join_code) = upper(trim(p_join_code))
    and published
  limit 1;
  if not found then
    raise exception 'Quiz introuvable ou fermé';
  end if;

  -- Mode évaluation : aucune correction n'est renvoyée.
  if not v_quiz.training_mode then
    return jsonb_build_object('available', false);
  end if;

  select * into v_learner
  from public.ecoquiz_learners
  where upper(learner_code) = upper(trim(p_learner_code))
    and class_id = v_quiz.class_id
  limit 1;
  if not found then
    raise exception 'Code élève inconnu pour ce quiz';
  end if;

  -- La correction n'existe que pour un élève qui a déjà participé.
  select * into v_attempt
  from public.ecoquiz_attempts
  where quiz_id = v_quiz.id
    and learner_id = v_learner.id
  order by completed_at desc
  limit 1;
  if not found then
    return jsonb_build_object('available', false);
  end if;

  return jsonb_build_object(
    'available', true,
    'score', v_attempt.score,
    'max_score', v_attempt.max_score,
    'items', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'item_order', q.item_order,
               'prompt', q.prompt,
               'options', q.options,
               'correct_index', q.correct_index,
               'explanation', q.explanation,
               'answer_index', r.answer_index,
               'is_correct', coalesce(r.is_correct, false)
             ) order by q.item_order), '[]'::jsonb)
      from public.ecoquiz_quiz_questions q
      left join public.ecoquiz_attempt_responses r
        on r.question_id = q.id and r.attempt_id = v_attempt.id
      where q.quiz_id = v_quiz.id
    )
  );
end;
$$;

revoke all on function public.ecoquiz_student_correction(text, text) from public;
grant execute on function public.ecoquiz_student_correction(text, text) to anon, authenticated;
