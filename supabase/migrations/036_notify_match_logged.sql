-- ============================================
-- Tell players when a game is logged with them
-- ============================================
--
-- Sent to every registered player in a new game except the one who logged
-- it, when their seat counts at once (the pod doesn't ask for
-- confirmation). Pods that ask for confirmation keep sending
-- match_pending_confirmation instead.
--
-- AFTER ROW triggers run once the whole INSERT statement is done, so the
-- winners of a game inserted in one statement are all visible here.

CREATE OR REPLACE FUNCTION get_notification_ttl(p_type notification_type)
RETURNS interval
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public, pg_temp
AS $function$
BEGIN
  RETURN CASE p_type
    WHEN 'match_pending_confirmation' THEN INTERVAL '7 days'
    WHEN 'match_pending_approval' THEN INTERVAL '30 days'
    WHEN 'match_logged' THEN INTERVAL '30 days'
    WHEN 'collection_invite' THEN INTERVAL '14 days'
    WHEN 'collection_join_request' THEN INTERVAL '30 days'
    WHEN 'friend_request' THEN INTERVAL '30 days'
    WHEN 'friend_accepted' THEN INTERVAL '90 days'
    ELSE INTERVAL '30 days'
  END;
END;
$function$;

CREATE OR REPLACE FUNCTION notify_match_logged()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_match matches;
  v_format formats;
  v_pod collections;
  v_commander text;
  v_winners text[];
BEGIN
  IF NEW.user_id IS NULL OR NEW.confirmed_at IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_match FROM matches WHERE id = NEW.match_id;
  IF v_match.created_by IS NULL OR NEW.user_id = v_match.created_by THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_format FROM formats WHERE id = v_match.format_id;
  SELECT * INTO v_pod FROM collections WHERE id = v_match.pod_id;
  SELECT commander_name INTO v_commander FROM decks WHERE id = NEW.deck_id;

  SELECT coalesce(array_agg(coalesce(p.display_name, p.username, mp.placeholder_name, 'Player')), '{}')
  INTO v_winners
  FROM match_participants mp
  LEFT JOIN profiles p ON p.id = mp.user_id
  WHERE mp.match_id = NEW.match_id AND mp.is_winner;

  PERFORM create_notification(
    NEW.user_id,
    v_match.created_by,
    'match_logged',
    'match',
    NEW.match_id,
    jsonb_build_object(
      'match_id', NEW.match_id,
      'pod_id', v_match.pod_id,
      'pod_name', CASE WHEN coalesce(v_pod.is_personal, false) THEN NULL ELSE v_pod.name END,
      'format_name', v_format.name,
      'format_slug', v_format.slug,
      'played_at', v_match.played_at,
      'is_winner', NEW.is_winner,
      'commander_name', v_commander,
      'winner_names', to_jsonb(v_winners)
    )
  );

  RETURN NULL;
END;
$function$;

DROP TRIGGER IF EXISTS on_match_participant_logged ON match_participants;
CREATE TRIGGER on_match_participant_logged
  AFTER INSERT ON match_participants
  FOR EACH ROW EXECUTE FUNCTION notify_match_logged();

-- Trigger-only, like the other notify_* functions (see 027 and 034).
REVOKE ALL ON FUNCTION notify_match_logged() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION get_notification_ttl(notification_type) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION get_notification_ttl(notification_type) TO service_role;
