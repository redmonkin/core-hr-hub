export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      activity_logs: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string
          id: string
          user_id: string | null
        }
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type: string
          id?: string
          user_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          user_id?: string | null
        }
        Relationships: []
      }
      asset_assignments: {
        Row: {
          asset_id: string
          assigned_date: string
          created_at: string
          employee_id: string
          id: string
          notes: string | null
          returned_date: string | null
        }
        Insert: {
          asset_id: string
          assigned_date?: string
          created_at?: string
          employee_id: string
          id?: string
          notes?: string | null
          returned_date?: string | null
        }
        Update: {
          asset_id?: string
          assigned_date?: string
          created_at?: string
          employee_id?: string
          id?: string
          notes?: string | null
          returned_date?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_assignments_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_assignments_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_events: {
        Row: {
          amount: number | null
          asset_id: string
          created_at: string
          created_by: string | null
          employee_id: string | null
          event: string
          from_status: Database["public"]["Enums"]["asset_status"] | null
          id: string
          reason: string | null
          to_status: Database["public"]["Enums"]["asset_status"] | null
        }
        Insert: {
          amount?: number | null
          asset_id: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          event: string
          from_status?: Database["public"]["Enums"]["asset_status"] | null
          id?: string
          reason?: string | null
          to_status?: Database["public"]["Enums"]["asset_status"] | null
        }
        Update: {
          amount?: number | null
          asset_id?: string
          created_at?: string
          created_by?: string | null
          employee_id?: string | null
          event?: string
          from_status?: Database["public"]["Enums"]["asset_status"] | null
          id?: string
          reason?: string | null
          to_status?: Database["public"]["Enums"]["asset_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_events_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_events_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_issues: {
        Row: {
          asset_id: string
          created_at: string
          created_by: string | null
          description: string
          employee_id: string | null
          id: string
          kind: string
          resolution_notes: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        Insert: {
          asset_id: string
          created_at?: string
          created_by?: string | null
          description: string
          employee_id?: string | null
          id?: string
          kind: string
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          asset_id?: string
          created_at?: string
          created_by?: string | null
          description?: string
          employee_id?: string | null
          id?: string
          kind?: string
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "asset_issues_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_issues_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      asset_repairs: {
        Row: {
          actual_cost: number | null
          asset_id: string
          completed_by: string | null
          created_at: string
          created_by: string | null
          estimated_cost: number | null
          expected_return: string | null
          id: string
          issue_id: string | null
          notes: string | null
          outcome: string | null
          problem: string
          returned_date: string | null
          sent_date: string
          vendor: string | null
        }
        Insert: {
          actual_cost?: number | null
          asset_id: string
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          estimated_cost?: number | null
          expected_return?: string | null
          id?: string
          issue_id?: string | null
          notes?: string | null
          outcome?: string | null
          problem: string
          returned_date?: string | null
          sent_date?: string
          vendor?: string | null
        }
        Update: {
          actual_cost?: number | null
          asset_id?: string
          completed_by?: string | null
          created_at?: string
          created_by?: string | null
          estimated_cost?: number | null
          expected_return?: string | null
          id?: string
          issue_id?: string | null
          notes?: string | null
          outcome?: string | null
          problem?: string
          returned_date?: string | null
          sent_date?: string
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "asset_repairs_asset_id_fkey"
            columns: ["asset_id"]
            isOneToOne: false
            referencedRelation: "assets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asset_repairs_issue_id_fkey"
            columns: ["issue_id"]
            isOneToOne: false
            referencedRelation: "asset_issues"
            referencedColumns: ["id"]
          },
        ]
      }
      assets: {
        Row: {
          asset_code: string
          category: string
          created_at: string
          disposal_value: number | null
          id: string
          name: string
          notes: string | null
          purchase_cost: number | null
          purchase_date: string | null
          retire_reason: string | null
          retired_at: string | null
          serial_number: string | null
          status: Database["public"]["Enums"]["asset_status"]
          updated_at: string
          vendor: string | null
          warranty_end_date: string | null
        }
        Insert: {
          asset_code: string
          category: string
          created_at?: string
          disposal_value?: number | null
          id?: string
          name: string
          notes?: string | null
          purchase_cost?: number | null
          purchase_date?: string | null
          retire_reason?: string | null
          retired_at?: string | null
          serial_number?: string | null
          status?: Database["public"]["Enums"]["asset_status"]
          updated_at?: string
          vendor?: string | null
          warranty_end_date?: string | null
        }
        Update: {
          asset_code?: string
          category?: string
          created_at?: string
          disposal_value?: number | null
          id?: string
          name?: string
          notes?: string | null
          purchase_cost?: number | null
          purchase_date?: string | null
          retire_reason?: string | null
          retired_at?: string | null
          serial_number?: string | null
          status?: Database["public"]["Enums"]["asset_status"]
          updated_at?: string
          vendor?: string | null
          warranty_end_date?: string | null
        }
        Relationships: []
      }
      attendance_breaks: {
        Row: {
          attendance_record_id: string
          created_at: string
          id: string
          pause_latitude: number | null
          pause_location_name: string | null
          pause_longitude: number | null
          pause_time: string
          resume_latitude: number | null
          resume_location_name: string | null
          resume_longitude: number | null
          resume_time: string | null
        }
        Insert: {
          attendance_record_id: string
          created_at?: string
          id?: string
          pause_latitude?: number | null
          pause_location_name?: string | null
          pause_longitude?: number | null
          pause_time?: string
          resume_latitude?: number | null
          resume_location_name?: string | null
          resume_longitude?: number | null
          resume_time?: string | null
        }
        Update: {
          attendance_record_id?: string
          created_at?: string
          id?: string
          pause_latitude?: number | null
          pause_location_name?: string | null
          pause_longitude?: number | null
          pause_time?: string
          resume_latitude?: number | null
          resume_location_name?: string | null
          resume_longitude?: number | null
          resume_time?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_breaks_attendance_record_id_fkey"
            columns: ["attendance_record_id"]
            isOneToOne: false
            referencedRelation: "attendance_records"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance_records: {
        Row: {
          clock_in: string | null
          clock_in_latitude: number | null
          clock_in_location_name: string | null
          clock_in_longitude: number | null
          clock_out: string | null
          clock_out_latitude: number | null
          clock_out_location_name: string | null
          clock_out_longitude: number | null
          created_at: string
          date: string
          employee_id: string
          id: string
          notes: string | null
          status: string
          total_hours: number | null
          updated_at: string
          work_mode: string | null
        }
        Insert: {
          clock_in?: string | null
          clock_in_latitude?: number | null
          clock_in_location_name?: string | null
          clock_in_longitude?: number | null
          clock_out?: string | null
          clock_out_latitude?: number | null
          clock_out_location_name?: string | null
          clock_out_longitude?: number | null
          created_at?: string
          date?: string
          employee_id: string
          id?: string
          notes?: string | null
          status?: string
          total_hours?: number | null
          updated_at?: string
          work_mode?: string | null
        }
        Update: {
          clock_in?: string | null
          clock_in_latitude?: number | null
          clock_in_location_name?: string | null
          clock_in_longitude?: number | null
          clock_out?: string | null
          clock_out_latitude?: number | null
          clock_out_location_name?: string | null
          clock_out_longitude?: number | null
          created_at?: string
          date?: string
          employee_id?: string
          id?: string
          notes?: string | null
          status?: string
          total_hours?: number | null
          updated_at?: string
          work_mode?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attendance_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      company_events: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          end_date: string | null
          event_date: string
          event_type: string
          id: string
          is_holiday: boolean
          is_recurring: boolean
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          event_date: string
          event_type?: string
          id?: string
          is_holiday?: boolean
          is_recurring?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          end_date?: string | null
          event_date?: string
          event_type?: string
          id?: string
          is_holiday?: boolean
          is_recurring?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      departments: {
        Row: {
          created_at: string
          description: string | null
          id: string
          manager_id: string | null
          name: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          manager_id?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          manager_id?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "departments_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "departments_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_bank_details: {
        Row: {
          bank_account_number: string | null
          bank_name: string | null
          employee_id: string
          ifsc_code: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          bank_account_number?: string | null
          bank_name?: string | null
          employee_id: string
          ifsc_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          bank_account_number?: string | null
          bank_name?: string | null
          employee_id?: string
          ifsc_code?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_bank_details_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_bank_details_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_exits: {
        Row: {
          completed_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_notes: string | null
          checklist: Json | null
          email_note: string | null
          employee_id: string
          id: string
          last_working_day: string
          notes: string | null
          notified_at: string | null
          notify_emails: string[]
          notify_employee_ids: string[]
          notice_date: string
          reason: Database["public"]["Enums"]["exit_reason"]
          reminder_sent_at: string | null
          requested_by: string | null
          status: Database["public"]["Enums"]["exit_status"]
          updated_at: string
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          checklist?: Json | null
          email_note?: string | null
          employee_id: string
          id?: string
          last_working_day: string
          notes?: string | null
          notified_at?: string | null
          notify_emails?: string[]
          notify_employee_ids?: string[]
          notice_date?: string
          reason: Database["public"]["Enums"]["exit_reason"]
          reminder_sent_at?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["exit_status"]
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          checklist?: Json | null
          email_note?: string | null
          employee_id?: string
          id?: string
          last_working_day?: string
          notes?: string | null
          notified_at?: string | null
          notify_emails?: string[]
          notify_employee_ids?: string[]
          notice_date?: string
          reason?: Database["public"]["Enums"]["exit_reason"]
          reminder_sent_at?: string | null
          requested_by?: string | null
          status?: Database["public"]["Enums"]["exit_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "employee_exits_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_documents: {
        Row: {
          document_name: string
          document_type: string
          employee_id: string
          file_url: string
          financial_year: string | null
          id: string
          superseded_at: string | null
          uploaded_at: string
          uploaded_by: string | null
        }
        Insert: {
          document_name: string
          document_type: string
          employee_id: string
          file_url: string
          financial_year?: string | null
          id?: string
          superseded_at?: string | null
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Update: {
          document_name?: string
          document_type?: string
          employee_id?: string
          file_url?: string
          financial_year?: string | null
          id?: string
          superseded_at?: string | null
          uploaded_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employee_documents_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employee_documents_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      employee_leave_eligibility: {
        Row: {
          created_at: string
          created_by: string | null
          employee_id: string
          id: string
          leave_type_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          employee_id: string
          id?: string
          leave_type_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          employee_id?: string
          id?: string
          leave_type_id?: string
        }
        Relationships: []
      }
      employees: {
        Row: {
          address: string | null
          avatar_url: string | null
          city: string | null
          country: string | null
          created_at: string
          date_of_birth: string | null
          department_id: string | null
          designation: string
          email: string
          exit_date: string | null
          employee_code: string
          employment_type: string | null
          first_name: string
          gender: string | null
          hire_date: string
          id: string
          last_name: string
          manager_id: string | null
          phone: string | null
          status: Database["public"]["Enums"]["employee_status"]
          updated_at: string
          user_id: string | null
          working_days: number[] | null
          working_hours_end: string | null
          working_hours_start: string | null
        }
        Insert: {
          address?: string | null
          avatar_url?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          department_id?: string | null
          designation: string
          email: string
          exit_date?: string | null
          employee_code: string
          employment_type?: string | null
          first_name: string
          gender?: string | null
          hire_date: string
          id?: string
          last_name: string
          manager_id?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
          user_id?: string | null
          working_days?: number[] | null
          working_hours_end?: string | null
          working_hours_start?: string | null
        }
        Update: {
          address?: string | null
          avatar_url?: string | null
          city?: string | null
          country?: string | null
          created_at?: string
          date_of_birth?: string | null
          department_id?: string | null
          designation?: string
          email?: string
          exit_date?: string | null
          employee_code?: string
          employment_type?: string | null
          first_name?: string
          gender?: string | null
          hire_date?: string
          id?: string
          last_name?: string
          manager_id?: string | null
          phone?: string | null
          status?: Database["public"]["Enums"]["employee_status"]
          updated_at?: string
          user_id?: string | null
          working_days?: number[] | null
          working_hours_end?: string | null
          working_hours_start?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "employees_manager_id_fkey"
            columns: ["manager_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      exit_tasks: {
        Row: {
          asset_assignment_id: string | null
          category: string
          created_at: string
          done_at: string | null
          done_by: string | null
          exit_id: string
          id: string
          position: number
          title: string
        }
        Insert: {
          asset_assignment_id?: string | null
          category?: string
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          exit_id: string
          id?: string
          position?: number
          title: string
        }
        Update: {
          asset_assignment_id?: string | null
          category?: string
          created_at?: string
          done_at?: string | null
          done_by?: string | null
          exit_id?: string
          id?: string
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_tasks_exit_id_fkey"
            columns: ["exit_id"]
            isOneToOne: false
            referencedRelation: "employee_exits"
            referencedColumns: ["id"]
          },
        ]
      }
      goals: {
        Row: {
          category: string | null
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          employee_id: string
          employee_rating: number | null
          id: string
          last_reminder_sent: string | null
          manager_rating: number | null
          priority: string | null
          progress: number | null
          status: string
          title: string
          updated_at: string
        }
        Insert: {
          category?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          employee_id: string
          employee_rating?: number | null
          id?: string
          last_reminder_sent?: string | null
          manager_rating?: number | null
          priority?: string | null
          progress?: number | null
          status?: string
          title: string
          updated_at?: string
        }
        Update: {
          category?: string | null
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          employee_id?: string
          employee_rating?: number | null
          id?: string
          last_reminder_sent?: string | null
          manager_rating?: number | null
          priority?: string | null
          progress?: number | null
          status?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "goals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "goals_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_balances: {
        Row: {
          employee_id: string
          id: string
          leave_type_id: string
          total_days: number
          used_days: number
          year: number
        }
        Insert: {
          employee_id: string
          id?: string
          leave_type_id: string
          total_days?: number
          used_days?: number
          year: number
        }
        Update: {
          employee_id?: string
          id?: string
          leave_type_id?: string
          total_days?: number
          used_days?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "leave_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_balances_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_balances_leave_type_id_fkey"
            columns: ["leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_requests: {
        Row: {
          created_at: string
          days_count: number
          employee_id: string
          end_date: string
          id: string
          leave_type_id: string
          reason: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          start_date: string
          status: Database["public"]["Enums"]["leave_status"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          days_count: number
          employee_id: string
          end_date: string
          id?: string
          leave_type_id: string
          reason?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["leave_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          days_count?: number
          employee_id?: string
          end_date?: string
          id?: string
          leave_type_id?: string
          reason?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["leave_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_leave_type_id_fkey"
            columns: ["leave_type_id"]
            isOneToOne: false
            referencedRelation: "leave_types"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leave_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      leave_carry_forwards: {
        Row: {
          adjust_reason: string | null
          adjusted_at: string | null
          adjusted_by: string | null
          computed_days: number | null
          created_at: string
          days: number
          employee_id: string
          id: string
          leave_type_id: string
          year: number
        }
        Insert: {
          adjust_reason?: string | null
          adjusted_at?: string | null
          adjusted_by?: string | null
          computed_days?: number | null
          created_at?: string
          days: number
          employee_id: string
          id?: string
          leave_type_id: string
          year: number
        }
        Update: {
          adjust_reason?: string | null
          adjusted_at?: string | null
          adjusted_by?: string | null
          computed_days?: number | null
          created_at?: string
          days?: number
          employee_id?: string
          id?: string
          leave_type_id?: string
          year?: number
        }
        Relationships: []
      }
      leave_request_changes: {
        Row: {
          action: string
          changed_by: string | null
          created_at: string
          id: string
          leave_request_id: string
          new_days: number | null
          new_end_date: string | null
          new_start_date: string | null
          old_days: number
          old_end_date: string
          old_start_date: string
          reason: string | null
        }
        Insert: {
          action: string
          changed_by?: string | null
          created_at?: string
          id?: string
          leave_request_id: string
          new_days?: number | null
          new_end_date?: string | null
          new_start_date?: string | null
          old_days: number
          old_end_date: string
          old_start_date: string
          reason?: string | null
        }
        Update: {
          action?: string
          changed_by?: string | null
          created_at?: string
          id?: string
          leave_request_id?: string
          new_days?: number | null
          new_end_date?: string | null
          new_start_date?: string | null
          old_days?: number
          old_end_date?: string
          old_start_date?: string
          reason?: string | null
        }
        Relationships: []
      }
      leave_types: {
        Row: {
          carry_forward_max: number
          created_at: string
          days_per_year: number
          description: string | null
          id: string
          is_paid: boolean | null
          max_days_per_request: number | null
          max_days_per_year: number | null
          name: string
        }
        Insert: {
          carry_forward_max?: number
          created_at?: string
          days_per_year?: number
          description?: string | null
          id?: string
          is_paid?: boolean | null
          max_days_per_request?: number | null
          max_days_per_year?: number | null
          name: string
        }
        Update: {
          carry_forward_max?: number
          created_at?: string
          days_per_year?: number
          description?: string | null
          id?: string
          is_paid?: boolean | null
          max_days_per_request?: number | null
          max_days_per_year?: number | null
          name?: string
        }
        Relationships: []
      }
      notification_preferences: {
        Row: {
          attendance_reminder_notifications: boolean | null
          created_at: string
          event_notifications: boolean
          goal_reminder_notifications: boolean
          holiday_notifications: boolean
          id: string
          leave_status_notifications: boolean
          onboarding_notifications: boolean
          reimbursement_notifications: boolean
          review_notifications: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          attendance_reminder_notifications?: boolean | null
          created_at?: string
          event_notifications?: boolean
          goal_reminder_notifications?: boolean
          holiday_notifications?: boolean
          id?: string
          leave_status_notifications?: boolean
          onboarding_notifications?: boolean
          reimbursement_notifications?: boolean
          review_notifications?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          attendance_reminder_notifications?: boolean | null
          created_at?: string
          event_notifications?: boolean
          goal_reminder_notifications?: boolean
          holiday_notifications?: boolean
          id?: string
          leave_status_notifications?: boolean
          onboarding_notifications?: boolean
          reimbursement_notifications?: boolean
          review_notifications?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          link: string | null
          message: string
          read: boolean
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          link?: string | null
          message: string
          read?: boolean
          title: string
          type?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          link?: string | null
          message?: string
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      onboarding_requests: {
        Row: {
          address: string
          created_at: string
          date_of_birth: string
          designation: string
          email: string
          full_name: string
          gender: string
          id: string
          id_proof_url: string
          joining_date: string
          message: string | null
          offer_letter_url: string
          phone: string
          resume_url: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          submission_notified_at: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          address: string
          created_at?: string
          date_of_birth: string
          designation: string
          email: string
          full_name: string
          gender: string
          id?: string
          id_proof_url: string
          joining_date: string
          message?: string | null
          offer_letter_url: string
          phone: string
          resume_url: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submission_notified_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address?: string
          created_at?: string
          date_of_birth?: string
          designation?: string
          email?: string
          full_name?: string
          gender?: string
          id?: string
          id_proof_url?: string
          joining_date?: string
          message?: string | null
          offer_letter_url?: string
          phone?: string
          resume_url?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          submission_notified_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      organization_settings: {
        Row: {
          created_at: string
          id: string
          setting_key: string
          setting_value: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          setting_key: string
          setting_value?: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          setting_key?: string
          setting_value?: Json
          updated_at?: string
        }
        Relationships: []
      }
      payroll_records: {
        Row: {
          adjustment_amount: number
          adjustment_note: string | null
          hra: number | null
          medical_allowance: number | null
          other_allowances: number | null
          pf_deduction: number | null
          tax_deduction: number | null
          transport_allowance: number | null
          advance_amount_adjusted: number
          basic_salary: number
          created_at: string
          employee_id: string
          health_insurance: number
          id: string
          loss_of_pay_days: number
          lta_allowance: number
          month: number
          net_salary: number
          paid_at: string | null
          pf_employer_contribution: number
          professional_tax: number
          status: Database["public"]["Enums"]["payroll_status"]
          tds: number
          total_allowances: number | null
          total_deductions: number | null
          variable_pay: number
          year: number
        }
        Insert: {
          adjustment_amount?: number
          adjustment_note?: string | null
          hra?: number | null
          medical_allowance?: number | null
          other_allowances?: number | null
          pf_deduction?: number | null
          tax_deduction?: number | null
          transport_allowance?: number | null
          advance_amount_adjusted?: number
          basic_salary: number
          created_at?: string
          employee_id: string
          health_insurance?: number
          id?: string
          loss_of_pay_days?: number
          lta_allowance?: number
          month: number
          net_salary: number
          paid_at?: string | null
          pf_employer_contribution?: number
          professional_tax?: number
          status?: Database["public"]["Enums"]["payroll_status"]
          tds?: number
          total_allowances?: number | null
          total_deductions?: number | null
          variable_pay?: number
          year: number
        }
        Update: {
          adjustment_amount?: number
          adjustment_note?: string | null
          hra?: number | null
          medical_allowance?: number | null
          other_allowances?: number | null
          pf_deduction?: number | null
          tax_deduction?: number | null
          transport_allowance?: number | null
          advance_amount_adjusted?: number
          basic_salary?: number
          created_at?: string
          employee_id?: string
          health_insurance?: number
          id?: string
          loss_of_pay_days?: number
          lta_allowance?: number
          month?: number
          net_salary?: number
          paid_at?: string | null
          pf_employer_contribution?: number
          professional_tax?: number
          status?: Database["public"]["Enums"]["payroll_status"]
          tds?: number
          total_allowances?: number | null
          total_deductions?: number | null
          variable_pay?: number
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payroll_records_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      performance_reviews: {
        Row: {
          acknowledged_at: string | null
          acknowledged_by: string | null
          areas_for_improvement: string | null
          comments: string | null
          created_at: string
          employee_id: string
          id: string
          overall_rating: number | null
          review_date: string
          review_period: string
          reviewer_id: string | null
          status: string
          strengths: string | null
          updated_at: string
        }
        Insert: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          areas_for_improvement?: string | null
          comments?: string | null
          created_at?: string
          employee_id: string
          id?: string
          overall_rating?: number | null
          review_date?: string
          review_period: string
          reviewer_id?: string | null
          status?: string
          strengths?: string | null
          updated_at?: string
        }
        Update: {
          acknowledged_at?: string | null
          acknowledged_by?: string | null
          areas_for_improvement?: string | null
          comments?: string | null
          created_at?: string
          employee_id?: string
          id?: string
          overall_rating?: number | null
          review_date?: string
          review_period?: string
          reviewer_id?: string | null
          status?: string
          strengths?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "performance_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_reviews_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "performance_reviews_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          blocked: boolean
          blocked_at: string | null
          blocked_by: string | null
          created_at: string
          email: string
          full_name: string | null
          id: string
          updated_at: string
        }
        Insert: {
          avatar_url?: string | null
          blocked?: boolean
          blocked_at?: string | null
          blocked_by?: string | null
          created_at?: string
          email: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          blocked?: boolean
          blocked_at?: string | null
          blocked_by?: string | null
          created_at?: string
          email?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth_key: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          updated_at: string
          user_id: string
        }
        Insert: {
          auth_key: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          updated_at?: string
          user_id: string
        }
        Update: {
          auth_key?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      reimbursement_requests: {
        Row: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at: string
          description: string
          employee_id: string
          expense_date: string
          id: string
          paid_at: string | null
          paid_by: string | null
          receipt_url: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["reimbursement_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          category: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          description: string
          employee_id: string
          expense_date: string
          id?: string
          paid_at?: string | null
          paid_by?: string | null
          receipt_url: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["reimbursement_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          category?: Database["public"]["Enums"]["expense_category"]
          created_at?: string
          description?: string
          employee_id?: string
          expense_date?: string
          id?: string
          paid_at?: string | null
          paid_by?: string | null
          receipt_url?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["reimbursement_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reimbursement_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reimbursement_requests_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reimbursement_requests_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reimbursement_requests_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reimbursement_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reimbursement_requests_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      review_kpi_ratings: {
        Row: {
          created_at: string
          employee_rating: number | null
          goal_id: string
          id: string
          manager_rating: number | null
          review_id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          employee_rating?: number | null
          goal_id: string
          id?: string
          manager_rating?: number | null
          review_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          employee_rating?: number | null
          goal_id?: string
          id?: string
          manager_rating?: number | null
          review_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_kpi_ratings_goal_id_fkey"
            columns: ["goal_id"]
            isOneToOne: false
            referencedRelation: "goals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_kpi_ratings_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "performance_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          level: Database["public"]["Enums"]["permission_level"]
          module: Database["public"]["Enums"]["app_module"]
          role: Database["public"]["Enums"]["app_role"]
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          level: Database["public"]["Enums"]["permission_level"]
          module: Database["public"]["Enums"]["app_module"]
          role: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          level?: Database["public"]["Enums"]["permission_level"]
          module?: Database["public"]["Enums"]["app_module"]
          role?: Database["public"]["Enums"]["app_role"]
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      salary_history: {
        Row: {
          basic_salary: number
          change_reason: string | null
          changed_by: string | null
          created_at: string
          effective_from: string
          effective_to: string | null
          employee_id: string
          hra: number | null
          id: string
          medical_allowance: number | null
          other_allowances: number | null
          pf_deduction: number | null
          tax_deduction: number | null
          transport_allowance: number | null
        }
        Insert: {
          basic_salary: number
          change_reason?: string | null
          changed_by?: string | null
          created_at?: string
          effective_from: string
          effective_to?: string | null
          employee_id: string
          hra?: number | null
          id?: string
          medical_allowance?: number | null
          other_allowances?: number | null
          pf_deduction?: number | null
          tax_deduction?: number | null
          transport_allowance?: number | null
        }
        Update: {
          basic_salary?: number
          change_reason?: string | null
          changed_by?: string | null
          created_at?: string
          effective_from?: string
          effective_to?: string | null
          employee_id?: string
          hra?: number | null
          id?: string
          medical_allowance?: number | null
          other_allowances?: number | null
          pf_deduction?: number | null
          tax_deduction?: number | null
          transport_allowance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "salary_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_history_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_revisions: {
        Row: {
          adjustment_amount: number
          adjustment_note: string | null
          adjustment_payroll_id: string | null
          applied_at: string | null
          basic_salary: number
          created_at: string
          created_by: string | null
          decided_at: string | null
          decided_by: string | null
          decision_notes: string | null
          effective_from: string
          emailed_at: string | null
          employee_id: string
          hra: number
          id: string
          medical_allowance: number
          notify_employee: boolean
          other_allowances: number
          performance_review_id: string | null
          pf_deduction: number
          previous: Json | null
          reason: string | null
          revision_type: Database["public"]["Enums"]["salary_revision_type"]
          status: Database["public"]["Enums"]["salary_revision_status"]
          tax_deduction: number
          transport_allowance: number
          updated_at: string
        }
        Insert: {
          adjustment_amount?: number
          adjustment_note?: string | null
          adjustment_payroll_id?: string | null
          applied_at?: string | null
          basic_salary: number
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          effective_from: string
          emailed_at?: string | null
          employee_id: string
          hra?: number
          id?: string
          medical_allowance?: number
          notify_employee?: boolean
          other_allowances?: number
          performance_review_id?: string | null
          pf_deduction?: number
          previous?: Json | null
          reason?: string | null
          revision_type: Database["public"]["Enums"]["salary_revision_type"]
          status?: Database["public"]["Enums"]["salary_revision_status"]
          tax_deduction?: number
          transport_allowance?: number
          updated_at?: string
        }
        Update: {
          adjustment_amount?: number
          adjustment_note?: string | null
          adjustment_payroll_id?: string | null
          applied_at?: string | null
          basic_salary?: number
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          decided_by?: string | null
          decision_notes?: string | null
          effective_from?: string
          emailed_at?: string | null
          employee_id?: string
          hra?: number
          id?: string
          medical_allowance?: number
          notify_employee?: boolean
          other_allowances?: number
          performance_review_id?: string | null
          pf_deduction?: number
          previous?: Json | null
          reason?: string | null
          revision_type?: Database["public"]["Enums"]["salary_revision_type"]
          status?: Database["public"]["Enums"]["salary_revision_status"]
          tax_deduction?: number
          transport_allowance?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_revisions_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_revisions_performance_review_id_fkey"
            columns: ["performance_review_id"]
            isOneToOne: false
            referencedRelation: "performance_reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      salary_structures: {
        Row: {
          basic_salary: number
          created_at: string
          effective_from: string
          employee_id: string
          hra: number | null
          id: string
          medical_allowance: number | null
          other_allowances: number | null
          pf_deduction: number | null
          tax_deduction: number | null
          transport_allowance: number | null
          updated_at: string
        }
        Insert: {
          basic_salary: number
          created_at?: string
          effective_from: string
          employee_id: string
          hra?: number | null
          id?: string
          medical_allowance?: number | null
          other_allowances?: number | null
          pf_deduction?: number | null
          tax_deduction?: number | null
          transport_allowance?: number | null
          updated_at?: string
        }
        Update: {
          basic_salary?: number
          created_at?: string
          effective_from?: string
          employee_id?: string
          hra?: number | null
          id?: string
          medical_allowance?: number | null
          other_allowances?: number | null
          pf_deduction?: number | null
          tax_deduction?: number | null
          transport_allowance?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "salary_structures_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employee_directory"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "salary_structures_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: true
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      system_settings: {
        Row: {
          created_at: string
          description: string | null
          id: string
          setting_key: string
          setting_value: Json
          updated_at: string
        }
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          setting_key: string
          setting_value: Json
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          setting_key?: string
          setting_value?: Json
          updated_at?: string
        }
        Relationships: []
      }
      user_invitations: {
        Row: {
          accepted_at: string | null
          accepted_user_id: string | null
          created_at: string
          email: string
          employee_id: string | null
          expires_at: string | null
          full_name: string | null
          id: string
          invited_by: string | null
          last_sent_at: string | null
          revoked_at: string | null
          roles: Database["public"]["Enums"]["app_role"][]
          send_count: number
        }
        Insert: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          created_at?: string
          employee_id?: string | null
          email: string
          expires_at?: string | null
          full_name?: string | null
          id?: string
          invited_by?: string | null
          last_sent_at?: string | null
          revoked_at?: string | null
          roles?: Database["public"]["Enums"]["app_role"][]
          send_count?: number
        }
        Update: {
          accepted_at?: string | null
          accepted_user_id?: string | null
          created_at?: string
          email?: string
          employee_id?: string | null
          expires_at?: string | null
          full_name?: string | null
          id?: string
          invited_by?: string | null
          last_sent_at?: string | null
          revoked_at?: string | null
          roles?: Database["public"]["Enums"]["app_role"][]
          send_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "user_invitations_employee_id_fkey"
            columns: ["employee_id"]
            isOneToOne: false
            referencedRelation: "employees"
            referencedColumns: ["id"]
          },
        ]
      }
      user_permissions: {
        Row: {
          created_at: string
          granted_by: string | null
          level: Database["public"]["Enums"]["permission_level"]
          module: Database["public"]["Enums"]["app_module"]
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          level: Database["public"]["Enums"]["permission_level"]
          module: Database["public"]["Enums"]["app_module"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          level?: Database["public"]["Enums"]["permission_level"]
          module?: Database["public"]["Enums"]["app_module"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      employee_directory: {
        Row: {
          avatar_url: string | null
          department_id: string | null
          department_name: string | null
          designation: string | null
          email: string | null
          employee_code: string | null
          first_name: string | null
          hire_date: string | null
          id: string | null
          last_name: string | null
          phone: string | null
          status: Database["public"]["Enums"]["employee_status"] | null
        }
        Relationships: [
          {
            foreignKeyName: "employees_department_id_fkey"
            columns: ["department_id"]
            isOneToOne: false
            referencedRelation: "departments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      asset_close_issue: {
        Args: { _issue_id: string; _notes?: string; _status: string }
        Returns: undefined
      }
      asset_complete_repair: {
        Args: { _actual_cost?: number; _notes?: string; _outcome: string; _repair_id: string }
        Returns: undefined
      }
      asset_report_issue: {
        Args: { _asset_id: string; _description: string; _kind: string }
        Returns: string
      }
      asset_retire: {
        Args: { _asset_id: string; _disposal_value?: number; _notes?: string; _reason: string; _retired_on?: string }
        Returns: undefined
      }
      asset_send_for_repair: {
        Args: {
          _asset_id: string
          _estimated_cost?: number
          _expected_return?: string
          _issue_id?: string
          _problem: string
          _vendor?: string
        }
        Returns: string
      }
      asset_set_condition: {
        Args: { _asset_id: string; _reason: string; _status: Database["public"]["Enums"]["asset_status"] }
        Returns: undefined
      }
      can: {
        Args: {
          _level?: Database["public"]["Enums"]["permission_level"]
          _module: Database["public"]["Enums"]["app_module"]
        }
        Returns: boolean
      }
      complete_employee_exit: { Args: { _exit_id: string }; Returns: undefined }
      get_my_employee_id: { Args: never; Returns: string }
      cancel_leave_request: {
        Args: { _reason: string; _request_id: string }
        Returns: undefined
      }
      change_leave_dates: {
        Args: { _end: string; _reason: string; _request_id: string; _start: string }
        Returns: number
      }
      company_leave_calendar: {
        Args: { _from: string; _to: string }
        Returns: {
          avatar_url: string | null
          days_count: number
          department: string | null
          employee_id: string
          employee_name: string
          end_date: string
          leave_request_id: string
          leave_type: string
          start_date: string
        }[]
      }
      leave_balance: {
        Args: { _employee_id: string; _year: number }
        Returns: {
          allowance: number
          carried: number
          is_paid: boolean
          leave_type_id: string
          leave_type_name: string
          pending: number
          used: number
        }[]
      }
      is_tax_document_type: { Args: { _type: string }; Returns: boolean }
      leave_working_days: { Args: { _end: string; _start: string }; Returns: number }
      set_leave_carry_forward: {
        Args: { _days: number; _employee_id: string; _leave_type_id: string; _reason: string; _year: number }
        Returns: undefined
      }
      upcoming_celebrations: {
        Args: { _from: string; _to: string }
        Returns: {
          avatar_url: string | null
          celebration_date: string
          employee_id: string
          employee_name: string
          kind: string
          years: number | null
        }[]
      }
      withdraw_leave_request: { Args: { _request_id: string }; Returns: undefined }
      get_my_permissions: { Args: never; Returns: Json }
      has_any_module_access: { Args: never; Returns: boolean }
      is_active_member: { Args: never; Returns: boolean }
      is_admin: { Args: never; Returns: boolean }
      is_email_domain_allowed: { Args: { _email: string }; Returns: boolean }
      is_manager_of: { Args: { _employee_id: string }; Returns: boolean }
      is_not_blocked: { Args: never; Returns: boolean }
    }
    Enums: {
      app_module:
        | "employees"
        | "onboarding"
        | "attendance"
        | "leaves"
        | "reimbursements"
        | "performance"
        | "assets"
        | "payroll"
        | "calendar"
        | "settings"
      app_role: "admin" | "hr" | "manager" | "employee"
      asset_status:
        | "available"
        | "assigned"
        | "in_repair"
        | "retired"
        | "damaged"
        | "lost"
      employee_status: "active" | "inactive" | "onboarding" | "offboarded"
      exit_reason:
        | "resignation"
        | "termination"
        | "end_of_contract"
        | "retirement"
        | "other"
      exit_status:
        | "requested"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "declined"
      expense_category:
        | "travel"
        | "food"
        | "accommodation"
        | "office_supplies"
        | "other"
      leave_status: "pending" | "approved" | "rejected" | "cancelled"
      payroll_status: "draft" | "processed" | "paid"
      permission_level: "view" | "manage"
      reimbursement_status: "pending" | "approved" | "rejected" | "paid"
      salary_revision_status:
        | "pending_approval"
        | "scheduled"
        | "applied"
        | "rejected"
        | "cancelled"
      salary_revision_type:
        | "annual_appraisal"
        | "promotion"
        | "market_correction"
        | "adjustment"
        | "other"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_module: [
        "employees",
        "onboarding",
        "attendance",
        "leaves",
        "reimbursements",
        "performance",
        "assets",
        "payroll",
        "calendar",
        "settings",
      ],
      app_role: ["admin", "hr", "manager", "employee"],
      asset_status: ["available", "assigned", "in_repair", "retired", "damaged", "lost"],
      employee_status: ["active", "inactive", "onboarding", "offboarded"],
      exit_reason: [
        "resignation",
        "termination",
        "end_of_contract",
        "retirement",
        "other",
      ],
      exit_status: [
        "requested",
        "in_progress",
        "completed",
        "cancelled",
        "declined",
      ],
      expense_category: [
        "travel",
        "food",
        "accommodation",
        "office_supplies",
        "other",
      ],
      leave_status: ["pending", "approved", "rejected", "cancelled"],
      payroll_status: ["draft", "processed", "paid"],
      permission_level: ["view", "manage"],
      reimbursement_status: ["pending", "approved", "rejected", "paid"],
      salary_revision_status: ["pending_approval", "scheduled", "applied", "rejected", "cancelled"],
      salary_revision_type: ["annual_appraisal", "promotion", "market_correction", "adjustment", "other"],
    },
  },
} as const
