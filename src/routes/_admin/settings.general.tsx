import { createFileRoute } from '@tanstack/react-router'
import { detailsLoader } from '@/lib/details'
import { CREW } from '@/lib/documents'
import {
	DetailsPage,
	useDetailsSections,
} from '@/components/crew/details-panel'
import { ThemePicker } from '@/components/theme-picker'

export const Route = createFileRoute('/_admin/settings/general')({
	loader: ({ context }) => detailsLoader(context.queryClient, CREW),
	component: GeneralTab,
})

// The Ready Room's details at full width: what holds across every project.
// Appearance is this browser's alone, so it is here and not in the room's
// details panel, which shows what the crew shares.
function GeneralTab() {
	const sections = useDetailsSections(CREW)
	return (
		<DetailsPage
			sections={[
				{ key: 'appearance', title: 'Appearance', content: <ThemePicker /> },
				...sections,
			]}
		/>
	)
}
