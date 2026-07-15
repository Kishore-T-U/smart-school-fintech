import csv
import random

def format_student_data(input_file, output_file):
    print("🧹 Starting data cleansing process...")
    
    # Sections to randomly distribute the students into
    available_sections = ['10-A', '10-B', '11-A', '11-B', '12-Sci']
    
    try:
        with open(input_file, mode='r', encoding='utf-8-sig') as infile, \
             open(output_file, mode='w', newline='', encoding='utf-8') as outfile:
             
            reader = csv.DictReader(infile)
            
            # These are the exact headers our FastAPI bulk-upload expects
            fieldnames = ['id', 'name', 'email', 'section', 'mobile', 'fees_due', 'batch_year']
            writer = csv.DictWriter(outfile, fieldnames=fieldnames)
            writer.writeheader()
            
            for index, row in enumerate(reader, start=1):
                # 1. Keep the Name
                name = row.get('name', f"Unknown Student {index}")
                
                # 2. Generate the missing mandatory data
                stu_id = f"STU-{index:03d}" # Generates STU-001, STU-002, etc.
                
                # Create a realistic email based on their name (e.g., kiana.lor@omni.edu)
                email = name.replace(" ", ".").lower() + "@omni.edu"
                
                # Generate a mock 10-digit mobile number
                mobile = f"98765{index:05d}" 
                
                # Assign random academic and financial data
                section = random.choice(available_sections)
                fees_due = random.choice([0, 0, 0, 5000, 12000]) # Most have 0 dues, some have pending
                batch = "2026"
                
                # Write the optimized row to the new file
                writer.writerow({
                    'id': stu_id,
                    'name': name,
                    'email': email,
                    'section': section,
                    'mobile': mobile,
                    'fees_due': fees_due,
                    'batch_year': batch
                })
                
        print(f"✅ Success! Cleaned data saved to {output_file}. Ready for bulk upload!")
        
    except FileNotFoundError:
        print(f"❌ Error: Could not find {input_file}. Make sure it is saved in the same folder.")

# Run the function
if __name__ == "__main__":
    format_student_data('raw_data.csv', 'students.csv')