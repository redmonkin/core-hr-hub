import { useState } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarDays, Plus, Pencil, Trash2, PartyPopper, Briefcase, Users, ChevronLeft, ChevronRight, Mail } from "lucide-react";
import { useCompanyEvents, useCreateCompanyEvent, useUpdateCompanyEvent, useDeleteCompanyEvent, CompanyEvent } from "@/hooks/useCompanyEvents";
import { usePermissions } from "@/hooks/usePermissions";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { format, addMonths, subMonths, isSameDay, parseISO } from "date-fns";
import { toneClass } from "@/lib/statusStyles";
const EVENT_TYPES = [{
  value: "holiday",
  label: "Public Holiday",
  icon: PartyPopper,
  color: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
}, {
  value: "company",
  label: "Company Event",
  icon: Briefcase,
  color: "bg-primary/10 text-primary"
}, {
  value: "meeting",
  label: "All-Hands Meeting",
  icon: Users,
  color: "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300"
}, {
  value: "other",
  label: "Other",
  icon: CalendarDays,
  color: "bg-muted text-muted-foreground"
}];
const CompanyCalendar = () => {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | undefined>(undefined);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CompanyEvent | null>(null);
  const [isSendingNotifications, setIsSendingNotifications] = useState(false);
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    event_date: "",
    event_type: "company",
    is_holiday: false
  });
  const {
    data: events,
    isLoading
  } = useCompanyEvents(currentMonth);
  const createEvent = useCreateCompanyEvent();
  const updateEvent = useUpdateCompanyEvent();
  const deleteEvent = useDeleteCompanyEvent();
  const { can } = usePermissions();
  const canManageEvents = can("calendar", "manage");
  const resetForm = () => {
    setFormData({
      title: "",
      description: "",
      event_date: "",
      event_type: "company",
      is_holiday: false
    });
    setEditingEvent(null);
  };
  const handleCreate = async () => {
    if (!formData.title.trim() || !formData.event_date) {
      toast.error("Title and date are required");
      return;
    }
    try {
      await createEvent.mutateAsync({
        title: formData.title.trim(),
        description: formData.description.trim() || undefined,
        event_date: formData.event_date,
        event_type: formData.event_type,
        is_holiday: formData.is_holiday
      });
      toast.success("Event created successfully");
      setIsCreateOpen(false);
      resetForm();
    } catch (error) {
      toast.error("Failed to create event");
    }
  };
  const handleUpdate = async () => {
    if (!editingEvent || !formData.title.trim() || !formData.event_date) {
      toast.error("Title and date are required");
      return;
    }
    try {
      await updateEvent.mutateAsync({
        id: editingEvent.id,
        title: formData.title.trim(),
        description: formData.description.trim() || undefined,
        event_date: formData.event_date,
        event_type: formData.event_type,
        is_holiday: formData.is_holiday
      });
      toast.success("Event updated successfully");
      setEditingEvent(null);
      resetForm();
    } catch (error) {
      toast.error("Failed to update event");
    }
  };
  const handleDelete = async (id: string) => {
    try {
      await deleteEvent.mutateAsync(id);
      toast.success("Event deleted successfully");
    } catch (error) {
      toast.error("Failed to delete event");
    }
  };
  const openEdit = (event: CompanyEvent) => {
    setEditingEvent(event);
    setFormData({
      title: event.title,
      description: event.description || "",
      event_date: event.event_date,
      event_type: event.event_type,
      is_holiday: event.is_holiday
    });
  };
  const openCreateWithDate = (date: Date) => {
    setFormData({
      ...formData,
      event_date: format(date, "yyyy-MM-dd")
    });
    setIsCreateOpen(true);
  };
  const getEventTypeConfig = (type: string) => {
    // Legacy rows use the DB default "event" — treat those as company events
    const normalized = type === "event" ? "company" : type;
    return EVENT_TYPES.find(t => t.value === normalized) || EVENT_TYPES[3];
  };
  const sendNotifications = async () => {
    setIsSendingNotifications(true);
    try {
      const {
        data,
        error
      } = await supabase.functions.invoke("event-notification");
      if (error) throw error;
      toast.success(data.message || "Notifications sent successfully");
    } catch (error) {
      console.error("Error sending notifications:", error);
      toast.error("Failed to send notifications");
    } finally {
      setIsSendingNotifications(false);
    }
  };
  const eventsOnSelectedDate = selectedDate ? events?.filter(e => isSameDay(parseISO(e.event_date), selectedDate)) : [];
  const isHolidayEvent = (e: CompanyEvent) => e.is_holiday || e.event_type === "holiday";
  const holidayDates = events?.filter(isHolidayEvent).map(e => parseISO(e.event_date)) || [];
  const eventDates = events?.filter(e => !isHolidayEvent(e)).map(e => parseISO(e.event_date)) || [];
  const holidayCount = events?.filter(isHolidayEvent).length || 0;
  // Everything that isn't a holiday (company events, all-hands, other) counts as a company event
  const companyEventCount = events?.filter(e => !isHolidayEvent(e)).length || 0;
  const calendarStats = [{
    label: "Holidays",
    value: holidayCount,
    icon: PartyPopper,
    tile: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300"
  }, {
    label: "Company events",
    value: companyEventCount,
    icon: Briefcase,
    tile: "bg-primary/10 text-primary"
  }, {
    label: "Total events",
    value: events?.length || 0,
    icon: CalendarDays,
    tile: "bg-muted text-foreground"
  }];
  return <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground sm:text-3xl">Calendar</h1>
            <p className="text-muted-foreground">View holidays and company events</p>
          </div>
          {canManageEvents && <div className="flex gap-2">
              <Button variant="outline" className="flex-1 sm:flex-none" onClick={sendNotifications} disabled={isSendingNotifications} title="Emails everyone next week's holidays, events, leave and celebrations (sent automatically on Mondays)">
                <Mail className="mr-2 h-4 w-4" />
                {isSendingNotifications ? "Sending..." : "Email next week"}
              </Button>
              <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
                <DialogTrigger asChild>
                  <Button className="flex-1 sm:flex-none" onClick={() => resetForm()}>
                    <Plus className="mr-2 h-4 w-4" />
                    Add event
                  </Button>
                </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create Event</DialogTitle>
                  <DialogDescription>Add a new holiday or company event</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="title">Title *</Label>
                    <Input id="title" placeholder="e.g., Independence Day" value={formData.title} onChange={e => setFormData({
                    ...formData,
                    title: e.target.value
                  })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="event_date">Date *</Label>
                    <Input id="event_date" type="date" value={formData.event_date} onChange={e => setFormData({
                    ...formData,
                    event_date: e.target.value
                  })} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="event_type">Event Type</Label>
                    <Select value={formData.event_type} onValueChange={value => setFormData({
                    ...formData,
                    event_type: value
                  })}>
                      <SelectTrigger id="event_type">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EVENT_TYPES.map(type => <SelectItem key={type.value} value={type.value}>
                            {type.label}
                          </SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea id="description" placeholder="Additional details about the event" value={formData.description} onChange={e => setFormData({
                    ...formData,
                    description: e.target.value
                  })} />
                  </div>
                  <div className="flex items-center space-x-2">
                    <Switch id="is_holiday" checked={formData.is_holiday} onCheckedChange={checked => setFormData({
                    ...formData,
                    is_holiday: checked
                  })} />
                    <Label htmlFor="is_holiday">Mark as paid holiday (office closed)</Label>
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleCreate} disabled={createEvent.isPending}>
                    Create
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
            </div>}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-3 gap-3 sm:gap-4">
          {calendarStats.map(stat => {
            const Icon = stat.icon;
            return <Card key={stat.label}>
                <CardContent className="flex flex-col items-start gap-2 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-6">
                  <div className={`shrink-0 rounded-xl p-2 sm:p-3 ${stat.tile}`}>
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xl font-bold sm:text-2xl">{stat.value}</p>
                    <p className="text-sm text-muted-foreground">{stat.label}<span className="hidden sm:inline"> this month</span></p>
                  </div>
                </CardContent>
              </Card>;
          })}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {/* Calendar */}
          <Card className="lg:col-span-2">
            <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
              <div>
                <CardTitle aria-live="polite">{format(currentMonth, "MMMM yyyy")}</CardTitle>
                <CardDescription>Click on a date to view events</CardDescription>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button variant="outline" size="icon" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))} aria-label="Previous month" title="Previous month">
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))} aria-label="Next month" title="Next month">
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {isLoading ? <Skeleton className="h-[300px] w-full" /> : <>
                  <Calendar mode="single" selected={selectedDate} onSelect={setSelectedDate} month={currentMonth} onMonthChange={setCurrentMonth} className="p-0" modifiers={{
                hasEvent: eventDates,
                hasHoliday: holidayDates
              }} modifiersClassNames={{
                hasEvent: "bg-primary/10 font-semibold text-primary aria-selected:bg-primary aria-selected:text-primary-foreground",
                hasHoliday: "bg-red-50 font-semibold text-red-700 dark:bg-red-950 dark:text-red-300 aria-selected:bg-primary aria-selected:text-primary-foreground"
              }} classNames={{
                months: "w-full",
                month: "w-full space-y-4",
                caption: "hidden",
                table: "w-full border-collapse",
                head_row: "grid grid-cols-7",
                head_cell: "py-1 text-center text-xs font-medium text-muted-foreground sm:text-sm",
                row: "mt-1 grid grid-cols-7 gap-1",
                cell: "relative p-0 text-center text-sm focus-within:relative focus-within:z-20",
                day: "inline-flex h-10 w-full items-center justify-center rounded-md text-sm font-normal transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:h-14 sm:text-base",
                day_selected: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground focus:bg-primary focus:text-primary-foreground",
                day_today: "ring-2 ring-inset ring-primary",
                day_outside: "text-muted-foreground aria-selected:text-primary-foreground",
                day_disabled: "text-muted-foreground opacity-50"
              }} />
                  <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t pt-4 text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <div className="h-3 w-3 rounded-sm bg-red-100 ring-1 ring-red-300 dark:bg-red-950" />
                      <span>Holiday</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-3 w-3 rounded-sm bg-primary/10 ring-1 ring-primary/40" />
                      <span>Event</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-3 w-3 rounded-sm ring-2 ring-inset ring-primary" />
                      <span>Today</span>
                    </div>
                  </div>
                </>}
            </CardContent>
          </Card>

          {/* Events List */}
          <Card>
            <CardHeader>
              <CardTitle>
                {selectedDate ? format(selectedDate, "MMM d, yyyy") : "Events this month"}
              </CardTitle>
              <CardDescription>
                {selectedDate ? <>Events on this date · <button type="button" className="underline-offset-4 hover:underline" onClick={() => setSelectedDate(undefined)}>Show all</button></> : format(currentMonth, "MMMM yyyy")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? <div className="space-y-4">
                  {[...Array(3)].map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}
                </div> : <div className="space-y-4">
                  {(selectedDate ? eventsOnSelectedDate : events)?.length === 0 ? <div className="flex h-32 flex-col items-center justify-center text-center text-muted-foreground">
                      <CalendarDays className="mb-2 h-8 w-8" />
                      <p>No events {selectedDate ? "on this date" : "this month"}</p>
                      {canManageEvents && selectedDate && <Button variant="link" size="sm" className="mt-2" onClick={() => openCreateWithDate(selectedDate)}>
                          Add an event
                        </Button>}
                    </div> : (selectedDate ? eventsOnSelectedDate : events)?.map(event => {
                const typeConfig = getEventTypeConfig(event.event_type);
                const Icon = typeConfig.icon;
                return <div key={event.id} className="rounded-lg border p-4 transition-colors hover:bg-muted/50">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-3">
                              <div className={`shrink-0 rounded-lg p-2 ${typeConfig.color}`}>
                                <Icon className="h-4 w-4" aria-hidden="true" />
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium">{event.title}</p>
                                <p className="text-sm text-muted-foreground">
                                  {format(parseISO(event.event_date), "MMM d, yyyy")}
                                </p>
                                {event.is_holiday && <Badge variant="outline" className={`mt-1 ${toneClass("danger")}`}>
                                    Holiday
                                  </Badge>}
                              </div>
                            </div>
                            {canManageEvents && <div className="flex shrink-0 gap-1">
                                <Dialog open={editingEvent?.id === event.id} onOpenChange={open => !open && setEditingEvent(null)}>
                                  <DialogTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-8 sm:w-8" onClick={() => openEdit(event)} aria-label={`Edit ${event.title}`} title="Edit event">
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                  </DialogTrigger>
                                  <DialogContent>
                                    <DialogHeader>
                                      <DialogTitle>Edit Event</DialogTitle>
                                      <DialogDescription>Update event details</DialogDescription>
                                    </DialogHeader>
                                    <div className="space-y-4 py-4">
                                      <div className="space-y-2">
                                        <Label htmlFor="edit-title">Title *</Label>
                                        <Input id="edit-title" value={formData.title} onChange={e => setFormData({
                                ...formData,
                                title: e.target.value
                              })} />
                                      </div>
                                      <div className="space-y-2">
                                        <Label htmlFor="edit-event_date">Date *</Label>
                                        <Input id="edit-event_date" type="date" value={formData.event_date} onChange={e => setFormData({
                                ...formData,
                                event_date: e.target.value
                              })} />
                                      </div>
                                      <div className="space-y-2">
                                        <Label htmlFor="edit-event_type">Event Type</Label>
                                        <Select value={formData.event_type} onValueChange={value => setFormData({
                                ...formData,
                                event_type: value
                              })}>
                                          <SelectTrigger id="edit-event_type">
                                            <SelectValue />
                                          </SelectTrigger>
                                          <SelectContent>
                                            {EVENT_TYPES.map(type => <SelectItem key={type.value} value={type.value}>
                                                {type.label}
                                              </SelectItem>)}
                                          </SelectContent>
                                        </Select>
                                      </div>
                                      <div className="space-y-2">
                                        <Label htmlFor="edit-description">Description</Label>
                                        <Textarea id="edit-description" value={formData.description} onChange={e => setFormData({
                                ...formData,
                                description: e.target.value
                              })} />
                                      </div>
                                      <div className="flex items-center space-x-2">
                                        <Switch id="edit-is_holiday" checked={formData.is_holiday} onCheckedChange={checked => setFormData({
                                ...formData,
                                is_holiday: checked
                              })} />
                                        <Label htmlFor="edit-is_holiday">
                                          Mark as paid holiday
                                        </Label>
                                      </div>
                                    </div>
                                    <DialogFooter>
                                      <Button variant="outline" onClick={() => setEditingEvent(null)}>
                                        Cancel
                                      </Button>
                                      <Button onClick={handleUpdate} disabled={updateEvent.isPending}>
                                        Save Changes
                                      </Button>
                                    </DialogFooter>
                                  </DialogContent>
                                </Dialog>

                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-10 w-10 sm:h-8 sm:w-8" aria-label={`Delete ${event.title}`} title="Delete event">
                                      <Trash2 className="h-4 w-4 text-destructive" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Delete Event</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Are you sure you want to delete "{event.title}"?
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => handleDelete(event.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                        Delete
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                              </div>}
                          </div>
                          {event.description && <p className="mt-2 text-sm text-muted-foreground">
                              {event.description}
                            </p>}
                        </div>;
              })}
                </div>}
            </CardContent>
          </Card>
        </div>
      </div>
    </DashboardLayout>;
};
export default CompanyCalendar;