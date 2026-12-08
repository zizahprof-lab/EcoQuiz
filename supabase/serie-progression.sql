-- ÉcoQuiz · Série et progression de l'élève (décembre 2026)
-- Lecture seule. Ne renvoie rien en mode Évaluation (aucune note révélée le jour du contrôle).
-- En mode Entraînement, renvoie à l'élève qui fournit son code personnel :
--   - ses 5 dernières notes sur CE quiz (pour le mini-graphique) ;
--   - sa série : nombre de jours consécutifs (heure de Paris), jusqu'à aujourd'hui,
--     où il a fait au moins un quiz de sa classe.

create or replace function public.ecoquiz_student_progress(
  p_join_code text,
  p_learner_code text
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_quiz public.ecoquiz_quizzes%rowtype;
  v_learner public.ecoquiz_learners%rowtype;
  v_streak int := 0;
  v_day date := (now() at time zone 'Europe/Paris')::date;
begin
  select * into v_quiz
  from public.ecoquiz_quizzes
  where join_code = upper(trim(p_join_code)) and published
  limit 1;
  if not found then raise exception 'Quiz introuvable ou fermé'; end if;

  if not v_quiz.training_mode then
    return jsonb_build_object('available', false);
  end if;

  select * into v_learner
  from public.ecoquiz_learners
  where learner_code = upper(trim(p_learner_code)) and class_id = v_quiz.class_id
  limit 1;
  if not found then raise exception 'Code élève inconnu pour ce quiz'; end if;

  -- Série : on remonte jour par jour tant qu'il y a une participation.
  loop
    exit when not exists (
      select 1 from public.ecoquiz_attempts a
      where a.learner_id = v_learner.id
        and (a.completed_at at time zone 'Europe/Paris')::date = v_day
    );
    v_streak := v_streak + 1;
    v_day := v_day - 1;
    exit when v_streak >= 365;
  end loop;

  return jsonb_build_object(
    'available', true,
    'streak_days', v_streak,
    'attempts', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'score', x.score, 'max_score', x.max_score, 'completed_at', x.completed_at
             ) order by x.completed_at), '[]'::jsonb)
      from (
        select a.score, a.max_score, a.completed_at
        from public.ecoquiz_attempts a
        where a.learner_id = v_learner.id and a.quiz_id = v_quiz.id
        order by a.completed_at desc
        limit 5
      ) x
    )
  );
end;
$$;

revoke all on function public.ecoquiz_student_progress(text, text) from public;
grant execute on function public.ecoquiz_student_progress(text, text) to anon, authenticated;
