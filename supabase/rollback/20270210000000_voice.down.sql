-- Takes 20270210000000_voice.sql back. The voice server then lets nobody in, and the app shows no microphone.
drop function if exists public.voice_access(text);
update public.games set manifest = manifest - 'voice' where manifest ? 'voice';
