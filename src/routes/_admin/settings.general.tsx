import { createFileRoute } from '@tanstack/react-router'
import { READY_ROOM } from '../../../shared/crew'
import { focusQuery } from '@/lib/focus'
import { handbookQuery } from '@/lib/handbook'
import { sharedRoomLoader } from '@/lib/shared-room'
import { standardsQuery } from '@/lib/standards'
import { CREW } from '@/lib/documents'
import {
	DetailsPage,
	useDetailsSections,
} from '@/components/crew/details-panel'

export const Route = createFileRoute('/_admin/settings/general')({
	loader: ({ context }) =>
		Promise.all([
			sharedRoomLoader(context.queryClient, READY_ROOM),
			context.queryClient.ensureQueryData(handbookQuery()),
			context.queryClient.ensureQueryData(focusQuery()),
			context.queryClient.ensureQueryData(standardsQuery()),
		]),
	component: GeneralTab,
})

// The Ready Room's details at full width: what holds across every project.
function GeneralTab() {
	return <DetailsPage sections={useDetailsSections(CREW)} />
}
