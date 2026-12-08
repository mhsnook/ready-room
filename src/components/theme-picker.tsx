import { Monitor, Moon, Sun } from 'lucide-react'
import { useTheme } from '@/components/theme-provider'
import { Section } from '@/components/crew/workspace-parts'
import type { Theme } from '@/lib/theme'

const options: Array<{ key: Theme; label: string; Icon: typeof Sun }> = [
	{ key: 'system', label: 'System', Icon: Monitor },
	{ key: 'light', label: 'Light', Icon: Sun },
	{ key: 'dark', label: 'Dark', Icon: Moon },
]

export function ThemePicker() {
	const { theme, setTheme } = useTheme()
	return (
		<Section title="Appearance">
			<fieldset
				className="bg-paper inline-flex rounded-md border border-neutral-200 p-0.5"
				data-testid="theme-picker"
			>
				<legend className="sr-only">Theme</legend>
				{options.map(({ key, label, Icon }) => (
					<label
						key={key}
						className="has-[:focus-visible]:ring-ring flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-sm text-neutral-600 hover:text-neutral-900 has-[:checked]:bg-neutral-100 has-[:checked]:font-semibold has-[:checked]:text-neutral-900 has-[:focus-visible]:ring-2"
						data-testid="theme-option"
						data-key={key}
					>
						<input
							type="radio"
							name="theme"
							value={key}
							aria-label={label}
							checked={theme === key}
							onChange={() => setTheme(key)}
							className="sr-only"
						/>
						<Icon className="size-4" aria-hidden />
						{label}
					</label>
				))}
			</fieldset>
			<p className="text-muted-foreground text-sm">
				For this browser only. System follows your device's setting.
			</p>
		</Section>
	)
}
