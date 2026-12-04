<!-- Which input to listen to, once the microphone is on. -->
<script lang="ts">
  import { mic } from '../../common/audio/mic.svelte.ts';

  interface Props {
    id: string;
  }

  let { id }: Props = $props();
</script>

<select {id} value={mic.deviceId} onchange={(e) => mic.request(e.currentTarget.value)}>
  {#each mic.devices as device (device.deviceId)}
    <option value={device.deviceId}>{device.label}</option>
  {/each}
</select>
