import { createFileRoute, Link, Outlet } from '@tanstack/react-router'
import { Download, FolderGit2 } from 'lucide-react'
import { buttonVariants } from '@/components/ui/button'
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { MobileSidebarButton } from '@/components/crew/crew-sidebar'

const tabs = [
	{ to: '/settings/memories', label: 'Memories', key: 'memories' },
	{ to: '/settings/projects', label: 'Projects', key: 'projects' },
	{ to: '/settings/general', label: 'General', key: 'general' },
	{ to: '/settings/agents', label: 'Agents', key: 'agents' },
] as const

export const Route = createFileRoute('/_admin/settings')({
	component: SettingsLayout,
})

const iconLink = cn(
	buttonVariants({ variant: 'ghost', size: 'icon' }),
	'text-muted-foreground'
)

function SettingsLayout() {
	return (
		<div className="w-full space-y-5 px-4 pt-6 pb-8 md:px-8">
			<div className="flex items-center gap-3">
				<MobileSidebarButton />
				<h1 className="me-auto text-2xl font-semibold">Settings</h1>
				<Tooltip>
					<TooltipTrigger
						render={
							<Link
								to="/projects"
								aria-label="The Projects page"
								className={iconLink}
								data-testid="settings-projects-link"
							/>
						}
					>
						<FolderGit2 />
					</TooltipTrigger>
					<TooltipContent>Edit projects on the Projects page</TooltipContent>
				</Tooltip>
				<Tooltip>
					<TooltipTrigger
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
					</TooltipTrigger>
					<TooltipContent>Download everything as YAML</TooltipContent>
				</Tooltip>
			</div>
			<nav
				aria-label="Settings"
				className="-mx-4 flex gap-5 overflow-x-auto border-b px-4 md:-mx-8 md:px-8"
			>
				{tabs.map((tab) => (
					<Link
						key={tab.key}
						to={tab.to}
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
