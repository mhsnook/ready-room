import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { Download, FolderGit2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import { IconTip } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { MobileSidebarButton } from '@/components/crew/crew-sidebar'
import { useActiveInView } from '@/components/crew/settings-picker'

// By room first, then one kind across every room.
const tabs = [
	{ key: 'general', label: 'General' },
	{ key: 'projects', label: 'Projects' },
	{ key: 'agents', label: 'Agents' },
	{ key: 'memories', label: 'All memories' },
	{ key: 'documents', label: 'All documents' },
	{ key: 'rituals', label: 'All rituals' },
] as const

export const Route = createFileRoute('/_admin/settings')({
	component: SettingsLayout,
})

const iconLink = cn(
	buttonVariants({ variant: 'ghost', size: 'icon' }),
	'text-muted-foreground'
)

function SettingsLayout() {
	const tabRow = useActiveInView<HTMLElement>()
	return (
		<div className="w-full space-y-5 px-4 pt-6 pb-8 md:px-8">
			<div className="flex items-center gap-3">
				<MobileSidebarButton />
				<h1 className="me-auto text-2xl font-semibold">Settings</h1>
				<IconTip
					label="Add a project on the Projects page"
					render={
						<Link
							to="/projects"
							className={iconLink}
							data-testid="settings-projects-link"
						/>
					}
				>
					<FolderGit2 />
				</IconTip>
				<IconTip
					label="Download everything as YAML"
					render={
						<a
							href="/api/crew/export"
							download
							aria-label="Download everything as YAML"
							className={iconLink}
							data-testid="settings-export-link"
						/>
					}
				>
					<Download />
				</IconTip>
			</div>
			<nav
				ref={tabRow}
				aria-label="Settings"
				className="-mx-4 flex gap-5 overflow-x-auto border-b px-4 md:-mx-8 md:px-8"
			>
				{tabs.map((tab) => (
					<Link
						key={tab.key}
						to={`/settings/${tab.key}`}
						className="text-muted-foreground hover:text-foreground data-[status=active]:border-primary-700 data-[status=active]:text-foreground -mb-px shrink-0 border-b-2 border-transparent pb-2 text-sm font-semibold whitespace-nowrap"
						data-testid="settings-tab"
						data-key={tab.key}
					>
						{tab.label}
					</Link>
				))}
			</nav>
			<Outlet />
		</div>
	)
}
