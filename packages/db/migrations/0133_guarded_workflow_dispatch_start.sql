-- Prevent an obsolete, never-delivered workflow dispatch from reaching GitHub.
-- The old completion guard remains authoritative after the external call; the
-- delivery-start boundary cannot atomically cancel a call that already crossed it.
create or replace function boardreadyops_mark_control_plane_outbox_delivery_started(
  p_outbox_id text,
  p_worker_id text,
  p_now timestamptz
)
returns text
language plpgsql
security invoker
as $$
declare
  v_effect control_plane_outbox%rowtype;
  v_run release_runs%rowtype;
  v_attempt release_run_attempts%rowtype;
begin
  -- Same outbox -> run -> attempt lock order as guarded workflow completion.
  select *
    into v_effect
    from control_plane_outbox
   where id = p_outbox_id
     and status = 'leased'
     and lease_owner = p_worker_id
   for update;

  if not found then
    return 'stale';
  end if;

  if v_effect.effect_type = 'github.workflow.dispatch' then
    -- Once delivery started the outcome can be uncertain. Never retire it as
    -- unsent or let a repeated invocation of this lease dispatch again.
    if p_now is null
      or v_effect.lease_expires_at <= p_now
      or v_effect.delivery_started_at is not null
      or v_effect.release_run_id is null
      or v_effect.execution_attempt_id is null
      or v_effect.expected_run_version is null
      or v_effect.expected_attempt_version is null
    then
      return 'stale';
    end if;

    select *
      into v_run
      from release_runs
     where id = v_effect.release_run_id
     for update;

    if not found then
      return 'stale';
    end if;

    select *
      into v_attempt
      from release_run_attempts
     where id = v_effect.execution_attempt_id
       and run_id = v_run.id
     for update;

    if not found then
      return 'stale';
    end if;

    -- Retire only a proven superseded exact pair whose immutable versions
    -- preceded the supersession. This completes an unnecessary transport
    -- effect, NOT an accepted readiness verdict; no GitHub call occurred.
    if v_run.status = 'superseded'
      and v_attempt.status = 'superseded'
      and v_run.execution_attempt_id = v_attempt.id
      and v_run.version > v_effect.expected_run_version
      and v_attempt.version > v_effect.expected_attempt_version
    then
      update control_plane_outbox
         set status = 'completed',
             completed_at = p_now,
             lease_owner = null,
             lease_expires_at = null,
             external_result = jsonb_build_object(
               'disposition', 'skipped_superseded_before_dispatch',
               'deliveryAttempted', false
             ),
             last_error_class = null,
             last_error_message = null
       where id = p_outbox_id
         and status = 'leased'
         and lease_owner = p_worker_id
         and lease_expires_at > p_now
         and delivery_started_at is null;

      return 'stale';
    end if;

    -- The exact same version conditions as guarded completion must hold at
    -- delivery start. Other stale states remain on the existing lease and
    -- reconciliation/dead-letter path, never sent as a workflow dispatch.
    if v_run.status is distinct from 'queued'
      or v_run.execution_attempt_id is distinct from v_attempt.id
      or v_run.version is distinct from v_effect.expected_run_version
      or v_attempt.status is distinct from 'dispatching'
      or v_attempt.version is distinct from v_effect.expected_attempt_version
    then
      return 'stale';
    end if;
  end if;

  update control_plane_outbox
     set delivery_started_at = coalesce(delivery_started_at, p_now)
   where id = p_outbox_id
     and status = 'leased'
     and lease_owner = p_worker_id;

  if not found then
    return 'stale';
  end if;

  return 'started';
end;
$$;
