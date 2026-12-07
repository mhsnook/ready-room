import { createFileRoute } from '@tanstack/react-router'
import { detailsLoader } from '@/lib/details'
import { CREW } from '@/lib/documents'
import {
	DetailsPage,
	useDetailsSections,
} from '@/components/crew/details-panel'

export const Route = createFileRoute('/_admin/settings/general')({
	loader: ({ context }) => detailsLoader(context.queryClient, CREW),
	component: GeneralTab,
})

// The Ready Room's details at full width: what holds across every project.
function GeneralTab() {
	return <DetailsPage sections={useDetailsSections(CREW)} />
}
