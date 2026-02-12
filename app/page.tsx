'use client'

import { useState, useEffect } from 'react'
import { callAIAgent, type AIAgentResponse, type NormalizedAgentResponse } from '@/lib/aiAgent'
import {
  getSchedulesForAgent,
  getScheduleLogs,
  pauseSchedule,
  resumeSchedule,
  cronToHuman,
  type Schedule,
  type ExecutionLog,
} from '@/lib/scheduler'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Loader2, Calendar, Mail, Clock, Users, ExternalLink, Settings, CheckCircle2, XCircle, Play, Pause, RefreshCw, AlertCircle } from 'lucide-react'

const AGENT_ID = '698e347343d49bda6d7c03a4'

// Theme variables extracted from Heritage Premium theme
const THEME_VARS = {
  '--background': '35 29% 95%',
  '--foreground': '30 22% 14%',
  '--card': '35 29% 92%',
  '--card-foreground': '30 22% 14%',
  '--primary': '27 61% 26%',
  '--primary-foreground': '35 29% 95%',
  '--secondary': '35 20% 88%',
  '--secondary-foreground': '30 22% 14%',
  '--accent': '43 75% 38%',
  '--accent-foreground': '35 29% 95%',
  '--border': '27 61% 26%',
  '--muted': '35 15% 85%',
  '--muted-foreground': '30 22% 14%',
  '--ring': '27 61% 26%',
} as React.CSSProperties

interface MeetingDetail {
  meeting_title: string
  start_time: string
  duration_minutes: number
  attendees_count: number
  gmail_sent: boolean
  slack_sent: boolean
  meeting_link: string
}

interface MeetingReminderResponse {
  meetings_found: number
  reminders_sent: number
  details: MeetingDetail[]
  summary: string
}

// Helper function to render markdown
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-semibold text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-semibold text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-bold text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

// Helper component for meeting card
function MeetingCard({ meeting }: { meeting: MeetingDetail }) {
  return (
    <Card className="border-border shadow-sm hover:shadow-md transition-shadow">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <CardTitle className="text-base font-serif">{meeting.meeting_title}</CardTitle>
          <div className="flex gap-1 flex-shrink-0">
            {meeting.gmail_sent && (
              <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                <Mail className="w-3 h-3 mr-1" />
                Email
              </Badge>
            )}
            {meeting.slack_sent && (
              <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                <CheckCircle2 className="w-3 h-3 mr-1" />
                Slack
              </Badge>
            )}
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock className="w-4 h-4" />
          <span>{meeting.start_time}</span>
          <span className="text-xs">({meeting.duration_minutes} min)</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="w-4 h-4" />
          <span>{meeting.attendees_count} attendees</span>
        </div>
        {meeting.meeting_link && (
          <Button size="sm" variant="outline" className="w-full mt-2" asChild>
            <a href={meeting.meeting_link} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="w-3 h-3 mr-2" />
              Join Meeting
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

// Helper component for notification log entry
function NotificationLogEntry({ meeting, timestamp }: { meeting: MeetingDetail; timestamp: string }) {
  return (
    <div className="flex items-start gap-3 p-3 border-b border-border last:border-0 hover:bg-muted/30 transition-colors">
      <div className="flex-shrink-0 mt-1">
        <Calendar className="w-4 h-4 text-primary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium text-sm truncate">{meeting.meeting_title}</p>
          <span className="text-xs text-muted-foreground flex-shrink-0">{timestamp}</span>
        </div>
        <div className="flex gap-2 mt-1">
          {meeting.gmail_sent && (
            <div className="flex items-center gap-1 text-xs text-green-700">
              <CheckCircle2 className="w-3 h-3" />
              <span>Email sent</span>
            </div>
          )}
          {meeting.slack_sent && (
            <div className="flex items-center gap-1 text-xs text-blue-700">
              <CheckCircle2 className="w-3 h-3" />
              <span>Slack sent</span>
            </div>
          )}
          {!meeting.gmail_sent && !meeting.slack_sent && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <XCircle className="w-3 h-3" />
              <span>No notifications sent</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Home() {
  const [sampleDataEnabled, setSampleDataEnabled] = useState(false)
  const [loading, setLoading] = useState(false)
  const [agentResponse, setAgentResponse] = useState<MeetingReminderResponse | null>(null)
  const [executionHistory, setExecutionHistory] = useState<ExecutionLog[]>([])
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [activeSchedule, setActiveSchedule] = useState<Schedule | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [preferences, setPreferences] = useState({
    email: '',
    slackChannel: '#general',
    notificationsEnabled: true,
  })

  // Sample data for demonstration
  const sampleMeetings: MeetingDetail[] = [
    {
      meeting_title: 'Product Team Standup',
      start_time: '2026-02-12 10:00 AM',
      duration_minutes: 15,
      attendees_count: 8,
      gmail_sent: true,
      slack_sent: true,
      meeting_link: 'https://meet.google.com/abc-defg-hij',
    },
    {
      meeting_title: 'Client Demo - Acme Corp',
      start_time: '2026-02-12 2:00 PM',
      duration_minutes: 45,
      attendees_count: 5,
      gmail_sent: true,
      slack_sent: true,
      meeting_link: 'https://zoom.us/j/123456789',
    },
    {
      meeting_title: 'Sprint Planning',
      start_time: '2026-02-12 4:00 PM',
      duration_minutes: 60,
      attendees_count: 12,
      gmail_sent: true,
      slack_sent: false,
      meeting_link: 'https://meet.google.com/xyz-uvwx-rst',
    },
    {
      meeting_title: 'Engineering Design Review',
      start_time: '2026-02-13 11:00 AM',
      duration_minutes: 30,
      attendees_count: 6,
      gmail_sent: true,
      slack_sent: true,
      meeting_link: 'https://teams.microsoft.com/l/meetup-join/19%3a',
    },
    {
      meeting_title: 'Weekly 1:1 with Manager',
      start_time: '2026-02-13 3:30 PM',
      duration_minutes: 30,
      attendees_count: 2,
      gmail_sent: true,
      slack_sent: false,
      meeting_link: 'https://meet.google.com/manager-one-on-one',
    },
  ]

  const sampleResponse: MeetingReminderResponse = {
    meetings_found: 5,
    reminders_sent: 5,
    details: sampleMeetings,
    summary:
      '**Meeting Reminder Summary**\n\nSuccessfully scanned Google Calendar and found 5 upcoming meetings requiring reminders.\n\n**Notifications Sent:**\n- Email reminders: 5 sent via Gmail\n- Slack notifications: 3 sent to #team-calendar\n\n**Upcoming Highlights:**\n- Product Team Standup in 10 minutes\n- Client Demo with Acme Corp this afternoon\n- Sprint Planning session scheduled for 4 PM\n\nAll reminder notifications have been delivered successfully.',
  }

  // Fetch schedules and initial meetings on mount
  useEffect(() => {
    fetchScheduleData()
    // Automatically fetch real meetings on load
    if (!sampleDataEnabled) {
      handleInitialFetch()
    }
  }, [])

  // Toggle sample data
  useEffect(() => {
    if (sampleDataEnabled) {
      setAgentResponse(sampleResponse)
    } else {
      // When disabling sample data, fetch real data
      handleInitialFetch()
    }
  }, [sampleDataEnabled])

  const handleInitialFetch = async () => {
    setLoading(true)
    try {
      const result: AIAgentResponse = await callAIAgent(
        'Check for upcoming meetings and send reminders',
        AGENT_ID
      )
      if (result.success && result.response?.result) {
        setAgentResponse(result.response.result as MeetingReminderResponse)
      }
    } catch (error) {
      console.error('Error fetching meetings:', error)
    } finally {
      setLoading(false)
    }
  }

  const fetchScheduleData = async () => {
    const result = await getSchedulesForAgent(AGENT_ID)
    if (result.success && Array.isArray(result.schedules)) {
      setSchedules(result.schedules)
      if (result.schedules.length > 0) {
        setActiveSchedule(result.schedules[0])
        // Fetch execution logs for the first schedule
        if (result.schedules[0]?.id) {
          const logsResult = await getScheduleLogs(result.schedules[0].id, { limit: 10 })
          if (logsResult.success && Array.isArray(logsResult.executions)) {
            setExecutionHistory(logsResult.executions)
          }
        }
      }
    }
  }

  const handleCheckNow = async () => {
    setLoading(true)
    try {
      const result: AIAgentResponse = await callAIAgent(
        'Check for upcoming meetings and send reminders',
        AGENT_ID
      )
      if (result.success && result.response?.result) {
        setAgentResponse(result.response.result as MeetingReminderResponse)
        // Refresh execution logs after manual check
        await fetchScheduleData()
      }
    } catch (error) {
      console.error('Error checking meetings:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleToggleSchedule = async () => {
    if (!activeSchedule?.id) return
    setLoading(true)
    try {
      const result = activeSchedule.is_active
        ? await pauseSchedule(activeSchedule.id)
        : await resumeSchedule(activeSchedule.id)
      if (result.success) {
        await fetchScheduleData()
      }
    } catch (error) {
      console.error('Error toggling schedule:', error)
    } finally {
      setLoading(false)
    }
  }

  const displayMeetings = sampleDataEnabled ? sampleMeetings : (agentResponse?.details ?? [])
  const meetingsCount = agentResponse?.meetings_found ?? 0
  const remindersCount = agentResponse?.reminders_sent ?? 0

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Calendar className="w-8 h-8 text-primary" />
              <h1 className="text-2xl font-serif font-bold text-foreground">Meeting Reminder Hub</h1>
            </div>
            <div className="flex items-center gap-4">
              {/* Sample Data Toggle */}
              <div className="flex items-center gap-2 bg-background px-3 py-2 rounded-lg border border-border">
                <Switch
                  id="sample-data"
                  checked={sampleDataEnabled}
                  onCheckedChange={setSampleDataEnabled}
                />
                <Label htmlFor="sample-data" className="text-sm cursor-pointer">
                  Sample Data
                </Label>
              </div>

              {/* Settings Button */}
              <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline" size="icon">
                    <Settings className="w-4 h-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-md">
                  <DialogHeader>
                    <DialogTitle className="font-serif">Settings</DialogTitle>
                    <DialogDescription>
                      Manage your notification preferences and connected accounts
                    </DialogDescription>
                  </DialogHeader>
                  <Tabs defaultValue="connections" className="mt-4">
                    <TabsList className="grid w-full grid-cols-2">
                      <TabsTrigger value="connections">Connections</TabsTrigger>
                      <TabsTrigger value="preferences">Preferences</TabsTrigger>
                    </TabsList>
                    <TabsContent value="connections" className="space-y-4">
                      <div className="space-y-3">
                        <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-primary" />
                            <span className="text-sm font-medium">Google Calendar</span>
                          </div>
                          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            Connected
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
                          <div className="flex items-center gap-2">
                            <Mail className="w-4 h-4 text-primary" />
                            <span className="text-sm font-medium">Gmail</span>
                          </div>
                          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            Connected
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="w-4 h-4 text-primary" />
                            <span className="text-sm font-medium">Slack</span>
                          </div>
                          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                            <CheckCircle2 className="w-3 h-3 mr-1" />
                            Connected
                          </Badge>
                        </div>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        All services are connected and authenticated via Composio integrations.
                      </p>
                    </TabsContent>
                    <TabsContent value="preferences" className="space-y-4">
                      <div className="space-y-3">
                        <div>
                          <Label htmlFor="email" className="text-sm">
                            Email Address
                          </Label>
                          <Input
                            id="email"
                            type="email"
                            placeholder="your.email@company.com"
                            value={preferences.email}
                            onChange={(e) =>
                              setPreferences((prev) => ({ ...prev, email: e.target.value }))
                            }
                            className="mt-1"
                          />
                        </div>
                        <div>
                          <Label htmlFor="slack-channel" className="text-sm">
                            Slack Channel
                          </Label>
                          <Input
                            id="slack-channel"
                            placeholder="#team-calendar"
                            value={preferences.slackChannel}
                            onChange={(e) =>
                              setPreferences((prev) => ({ ...prev, slackChannel: e.target.value }))
                            }
                            className="mt-1"
                          />
                        </div>
                        <div className="flex items-center justify-between p-3 border border-border rounded-lg bg-card">
                          <Label htmlFor="notifications" className="text-sm cursor-pointer">
                            Enable Notifications
                          </Label>
                          <Switch
                            id="notifications"
                            checked={preferences.notificationsEnabled}
                            onCheckedChange={(checked) =>
                              setPreferences((prev) => ({ ...prev, notificationsEnabled: checked }))
                            }
                          />
                        </div>
                      </div>
                      <Button className="w-full bg-primary hover:bg-primary/90">
                        Save Preferences
                      </Button>
                    </TabsContent>
                  </Tabs>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Stats Bar */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Meetings Found
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{meetingsCount}</div>
            </CardContent>
          </Card>
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Reminders Sent
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">{remindersCount}</div>
            </CardContent>
          </Card>
          <Card className="border-border shadow-sm">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Schedule Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2">
                {activeSchedule?.is_active ? (
                  <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                    <Play className="w-3 h-3 mr-1" />
                    Active
                  </Badge>
                ) : (
                  <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                    <Pause className="w-3 h-3 mr-1" />
                    Paused
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Manual Check Button */}
        {!sampleDataEnabled && (
          <div className="mb-8">
            <Card className="border-border shadow-sm bg-gradient-to-br from-card to-secondary">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-serif font-semibold text-lg mb-1">Check for Meetings Now</h3>
                    <p className="text-sm text-muted-foreground">
                      Manually trigger a meeting check and send reminders
                    </p>
                  </div>
                  <Button
                    onClick={handleCheckNow}
                    disabled={loading}
                    className="bg-primary hover:bg-primary/90"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Checking...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Check Now
                      </>
                    )}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Two Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Left Column: Upcoming Meetings */}
          <div>
            <Card className="border-border shadow-md h-full">
              <CardHeader>
                <CardTitle className="font-serif flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-primary" />
                  Upcoming Meetings
                </CardTitle>
                <CardDescription>Next meetings requiring reminders</CardDescription>
              </CardHeader>
              <CardContent>
                {displayMeetings.length === 0 ? (
                  <div className="text-center py-12">
                    <Calendar className="w-12 h-12 text-muted-foreground mx-auto mb-3 opacity-40" />
                    <p className="text-muted-foreground text-sm">
                      No upcoming meetings found. Enable sample data to see examples.
                    </p>
                  </div>
                ) : (
                  <ScrollArea className="h-[600px] pr-4">
                    <div className="space-y-4">
                      {displayMeetings.map((meeting, idx) => (
                        <MeetingCard key={idx} meeting={meeting} />
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Right Column: Notification History & Schedule Management */}
          <div className="space-y-6">
            {/* Notification History */}
            <Card className="border-border shadow-md">
              <CardHeader>
                <CardTitle className="font-serif flex items-center gap-2">
                  <Mail className="w-5 h-5 text-primary" />
                  Notification History
                </CardTitle>
                <CardDescription>Recent reminder deliveries</CardDescription>
              </CardHeader>
              <CardContent>
                {displayMeetings.length === 0 ? (
                  <div className="text-center py-8">
                    <Mail className="w-10 h-10 text-muted-foreground mx-auto mb-2 opacity-40" />
                    <p className="text-muted-foreground text-sm">
                      No notification history available
                    </p>
                  </div>
                ) : (
                  <ScrollArea className="h-[300px]">
                    <div className="space-y-0">
                      {displayMeetings.map((meeting, idx) => (
                        <NotificationLogEntry
                          key={idx}
                          meeting={meeting}
                          timestamp={`${Math.floor(Math.random() * 30) + 1} min ago`}
                        />
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>

            {/* Schedule Management */}
            <Card className="border-border shadow-md">
              <CardHeader>
                <CardTitle className="font-serif flex items-center gap-2">
                  <Clock className="w-5 h-5 text-primary" />
                  Schedule Management
                </CardTitle>
                <CardDescription>Automated reminder schedule</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {activeSchedule ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <span className="text-sm font-medium">Status</span>
                        {activeSchedule.is_active ? (
                          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                            <Play className="w-3 h-3 mr-1" />
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                            <Pause className="w-3 h-3 mr-1" />
                            Paused
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                        <span className="text-sm font-medium">Frequency</span>
                        <span className="text-sm text-muted-foreground">
                          {activeSchedule.cron_expression
                            ? cronToHuman(activeSchedule.cron_expression)
                            : 'Every 5 minutes'}
                        </span>
                      </div>
                      {activeSchedule.next_run_time && (
                        <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                          <span className="text-sm font-medium">Next Run</span>
                          <span className="text-sm text-muted-foreground">
                            {new Date(activeSchedule.next_run_time).toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>
                    <Button
                      onClick={handleToggleSchedule}
                      disabled={loading}
                      variant="outline"
                      className="w-full"
                    >
                      {loading ? (
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      ) : activeSchedule.is_active ? (
                        <Pause className="w-4 h-4 mr-2" />
                      ) : (
                        <Play className="w-4 h-4 mr-2" />
                      )}
                      {activeSchedule.is_active ? 'Pause Schedule' : 'Resume Schedule'}
                    </Button>

                    {/* Run History */}
                    {executionHistory.length > 0 && (
                      <div className="mt-4">
                        <h4 className="text-sm font-semibold mb-2">Recent Executions</h4>
                        <ScrollArea className="h-[150px]">
                          <div className="space-y-2">
                            {executionHistory.map((execution) => (
                              <div
                                key={execution.id}
                                className="flex items-center justify-between p-2 bg-muted/30 rounded text-xs"
                              >
                                <div className="flex items-center gap-2">
                                  {execution.success ? (
                                    <CheckCircle2 className="w-3 h-3 text-green-600" />
                                  ) : (
                                    <XCircle className="w-3 h-3 text-red-600" />
                                  )}
                                  <span>
                                    {new Date(execution.executed_at).toLocaleString()}
                                  </span>
                                </div>
                                <span className="text-muted-foreground">
                                  {execution.success ? 'Success' : 'Failed'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </ScrollArea>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-6">
                    <AlertCircle className="w-10 h-10 text-muted-foreground mx-auto mb-2 opacity-40" />
                    <p className="text-sm text-muted-foreground">No active schedule found</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Summary Section */}
        {agentResponse?.summary && (
          <div className="mt-8">
            <Card className="border-border shadow-md">
              <CardHeader>
                <CardTitle className="font-serif">Summary</CardTitle>
              </CardHeader>
              <CardContent>{renderMarkdown(agentResponse.summary)}</CardContent>
            </Card>
          </div>
        )}

        {/* Agent Info Section */}
        <div className="mt-8">
          <Card className="border-border shadow-sm bg-muted/30">
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold text-foreground">Meeting Reminder Agent</h4>
                  <p className="text-xs text-muted-foreground">
                    Powered by Google Calendar, Gmail, and Slack integrations
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {loading && (
                    <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                      Active
                    </Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  )
}
