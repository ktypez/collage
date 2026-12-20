<script lang="ts">
	interface Props {
		value: string;
		onchange: (iso: string) => void;
	}

	let { value, onchange }: Props = $props();
</script>

<input
	class="input date-input"
	type="date"
	aria-label="วันที่"
	value={value}
	onchange={(event) => onchange(event.currentTarget.value)}
/>
